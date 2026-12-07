import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { JSONContent } from '@tiptap/core';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { appendActivity, extractPreviewText, sanitizeTipTapContent } from '@/lib/server/db';

const createPagePayloadSchema = z.object({
  id: z.string().optional(),
  action: z.enum(['create', 'duplicate']).default('create'),
  sourceId: z.string().optional(),
  title: z.string().trim().min(1).max(120).optional(),
  subtitle: z.string().trim().max(240).optional(),
  notebookId: z.string().min(1).optional(),
  folderId: z.string().nullable().optional(),
  pageType: z.enum(['Lecture', 'Practical', 'Reference', 'Notes', 'Strategy']).default('Notes'),
  tags: z.array(z.string().trim().max(40)).max(12).optional(),
  content: z.record(z.string(), z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = createPagePayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid page request.' },
      { status: 400 }
    );
  }

  const { db, workspaceId, userRow } = auth.ctx;
  const data = parsed.data;
  const author = String(userRow.name);

  if (data.action === 'duplicate' && data.sourceId) {
    const src = db
      .prepare('SELECT * FROM pages WHERE id = ? AND workspace_id = ?')
      .get(data.sourceId, workspaceId);
    if (!src) {
      return NextResponse.json({ error: 'Source page not found.' }, { status: 404 });
    }

    const id = data.id || `p-${crypto.randomUUID().slice(0, 10)}`;
    const now = Date.now();
    const copyTitle = `${String(src.title)} (Copy)`;

    db.prepare(`
      INSERT INTO pages (
        id, workspace_id, notebook_id, folder_id, title, subtitle, preview,
        notebook_name, folder_name, tags_json, page_type, favorite,
        edited_label, edited_order, created_at, created_order,
        last_opened_label, recent_group, author, content_json, comments_json, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      workspaceId,
      String(src.notebook_id),
      src.folder_id ? String(src.folder_id) : null,
      copyTitle,
      String(src.subtitle),
      String(src.preview),
      String(src.notebook_name),
      String(src.folder_name),
      String(src.tags_json),
      String(src.page_type),
      0,
      'Just now',
      0,
      'Today',
      0,
      'Just now',
      'Today',
      author,
      String(src.content_json),
      '[]',
      now
    );

    return NextResponse.json(
      {
        page: {
          id,
          title: copyTitle,
          subtitle: String(src.subtitle),
          preview: String(src.preview),
          notebookId: String(src.notebook_id),
          notebookName: String(src.notebook_name),
          folderId: src.folder_id ? String(src.folder_id) : null,
          folderName: String(src.folder_name),
          tags: JSON.parse(String(src.tags_json)) as string[],
          pageType: String(src.page_type),
          favorite: false,
          editedLabel: 'Just now',
          editedOrder: 0,
          createdAt: 'Today',
          createdOrder: 0,
          lastOpenedLabel: 'Just now',
          recentGroup: 'Today',
          author,
          content: JSON.parse(String(src.content_json)) as JSONContent,
          comments: [],
        },
      },
      { status: 201 }
    );
  }

  const targetNbId = data.notebookId;
  const nb = targetNbId
    ? db
        .prepare('SELECT id, name FROM notebooks WHERE id = ? AND workspace_id = ?')
        .get(targetNbId, workspaceId)
    : db
        .prepare('SELECT id, name FROM notebooks WHERE workspace_id = ? LIMIT 1')
        .get(workspaceId);

  if (!nb) {
    return NextResponse.json({ error: 'Target notebook not found.' }, { status: 404 });
  }

  const folder = data.folderId
    ? db
        .prepare('SELECT id, name FROM folders WHERE id = ? AND workspace_id = ?')
        .get(data.folderId, workspaceId)
    : null;

  const title = data.title?.trim() || 'Untitled Page';
  const rawContent: JSONContent = (data.content as JSONContent | undefined) ?? {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: title }] },
      {
        type: 'paragraph',
        content: [
          {
            type: 'text',
            text: 'Start writing here, or type "/" to insert headings, checklists, callouts, tables, equations, or code blocks.',
          },
        ],
      },
    ],
  };

  const sanitizedContent = sanitizeTipTapContent(rawContent);
  const preview = extractPreviewText(sanitizedContent);
  const subtitle = data.subtitle?.trim() || 'Draft document in Blocera workspace.';
  const tags = data.tags && data.tags.length > 0 ? data.tags : [data.pageType];
  const id = data.id || `p-${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();

  db.prepare('UPDATE pages SET edited_order = edited_order + 1 WHERE workspace_id = ?').run(
    workspaceId
  );

  db.prepare(`
    INSERT INTO pages (
      id, workspace_id, notebook_id, folder_id, title, subtitle, preview,
      notebook_name, folder_name, tags_json, page_type, favorite,
      edited_label, edited_order, created_at, created_order,
      last_opened_label, recent_group, author, content_json, comments_json, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    workspaceId,
    String(nb.id),
    folder ? String(folder.id) : null,
    title,
    subtitle,
    preview,
    String(nb.name),
    folder ? String(folder.name) : 'General',
    JSON.stringify(tags),
    data.pageType,
    0,
    'Just now',
    0,
    'Today',
    0,
    'Just now',
    'Today',
    author,
    JSON.stringify(sanitizedContent),
    '[]',
    now
  );

  appendActivity(
    db,
    workspaceId,
    'Created page',
    title,
    String(nb.id),
    folder ? String(folder.id) : undefined
  );

  return NextResponse.json(
    {
      page: {
        id,
        title,
        subtitle,
        preview,
        notebookId: String(nb.id),
        notebookName: String(nb.name),
        folderId: folder ? String(folder.id) : null,
        folderName: folder ? String(folder.name) : 'General',
        tags,
        pageType: data.pageType,
        favorite: false,
        editedLabel: 'Just now',
        editedOrder: 0,
        createdAt: 'Today',
        createdOrder: 0,
        lastOpenedLabel: 'Just now',
        recentGroup: 'Today',
        author,
        content: sanitizedContent,
        comments: [],
      },
    },
    { status: 201 }
  );
}
