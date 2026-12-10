import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { JSONContent } from '@tiptap/core';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import {
  appendActivity,
  extractPreviewText,
  parseJson,
  sanitizeTipTapContent,
  withTransaction,
} from '@/lib/server/db';
import { readJsonBodyWithLimit } from '@/lib/server/request';

const FALLBACK_DOC: JSONContent = { type: 'doc', content: [] };

const createPagePayloadSchema = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{3,64}$/).optional(),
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

export async function GET(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const { searchParams } = req.nextUrl;
  const limitParam = Number(searchParams.get('limit') ?? '50');
  const offsetParam = Number(searchParams.get('offset') ?? '0');
  const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 200) : 50;
  const offset = Number.isFinite(offsetParam) ? Math.max(Math.trunc(offsetParam), 0) : 0;

  const { db, workspaceId } = auth.ctx;
  const rows = db
    .prepare(
      `SELECT id, title, subtitle, preview, notebook_id, notebook_name, folder_id, folder_name,
              tags_json, page_type, favorite, edited_label, edited_order, created_at, created_order,
              last_opened_label, recent_group, author
       FROM pages
       WHERE workspace_id = ?
       ORDER BY edited_order ASC, updated_at DESC
       LIMIT ? OFFSET ?`
    )
    .all(workspaceId, limit, offset);

  const countRow = db
    .prepare('SELECT COUNT(*) AS total FROM pages WHERE workspace_id = ?')
    .get(workspaceId) as { total: number } | undefined;

  return NextResponse.json({
    pages: rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      subtitle: String(r.subtitle),
      preview: String(r.preview),
      notebookId: String(r.notebook_id),
      notebookName: String(r.notebook_name),
      folderId: r.folder_id ? String(r.folder_id) : null,
      folderName: String(r.folder_name),
      tags: parseJson<string[]>(r.tags_json, []),
      pageType: String(r.page_type),
      favorite: Number(r.favorite) === 1,
      editedLabel: String(r.edited_label),
      editedOrder: Number(r.edited_order),
      createdAt: String(r.created_at),
      createdOrder: Number(r.created_order),
      lastOpenedLabel: String(r.last_opened_label),
      recentGroup: String(r.recent_group),
      author: String(r.author),
    })),
    pagination: {
      limit,
      offset,
      total: Number(countRow?.total ?? 0),
    },
  });
}

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await readJsonBodyWithLimit(req);
  if (!bodyResult.ok) return bodyResult.response;
  const body = bodyResult.data;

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

    const id = data.id || `p-${crypto.randomUUID()}`;
    const now = Date.now();
    const copyTitle = `${String(src.title)} (Copy)`;
    const parsedTags = parseJson<string[]>(src.tags_json, []);
    const parsedContent = parseJson<JSONContent>(src.content_json, FALLBACK_DOC);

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
      JSON.stringify(parsedTags),
      String(src.page_type),
      0,
      'Just now',
      0,
      'Today',
      0,
      'Just now',
      'Today',
      author,
      JSON.stringify(parsedContent),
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
          tags: parsedTags,
          pageType: String(src.page_type),
          favorite: false,
          editedLabel: 'Just now',
          editedOrder: 0,
          createdAt: 'Today',
          createdOrder: 0,
          lastOpenedLabel: 'Just now',
          recentGroup: 'Today',
          author,
          content: parsedContent,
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
  const id = data.id || `p-${crypto.randomUUID()}`;
  const now = Date.now();

  withTransaction(db, () => {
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
  });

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
