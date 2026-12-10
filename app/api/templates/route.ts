import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { JSONContent } from '@tiptap/core';
import { z } from 'zod';
import { SEED_TEMPLATES } from '@/data/seed';
import { createTemplateSchema } from '@/lib/validations';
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

const createCustomPayload = createTemplateSchema.extend({
  action: z.literal('create').default('create'),
  id: z.string().regex(/^[a-zA-Z0-9_-]{3,64}$/).optional(),
  content: z.record(z.string(), z.unknown()).optional(),
});

const useTemplatePayload = z.object({
  action: z.literal('use'),
  templateId: z.string().min(1),
  titleOverride: z.string().trim().max(120).optional(),
  notebookId: z.string().optional(),
  folderId: z.string().nullable().optional(),
  pageId: z.string().regex(/^[a-zA-Z0-9_-]{3,64}$/).optional(),
});

const toggleFavPayload = z.object({
  templateId: z.string().min(1),
});

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const bodyResult = await readJsonBodyWithLimit(req);
  if (!bodyResult.ok) return bodyResult.response;
  if (!bodyResult.data || typeof bodyResult.data !== 'object' || Array.isArray(bodyResult.data)) {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }
  const body = bodyResult.data as Record<string, unknown>;

  const { db, workspaceId, userRow } = auth.ctx;

  if (body.action === 'use') {
    const parsed = useTemplatePayload.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: 'Invalid template selection.' }, { status: 400 });
    }

    const builtIn = SEED_TEMPLATES.find((t) => t.id === parsed.data.templateId);
    const customRow = db
      .prepare('SELECT * FROM custom_templates WHERE id = ? AND workspace_id = ?')
      .get(parsed.data.templateId, workspaceId);

    if (!builtIn && !customRow) {
      return NextResponse.json({ error: 'Template not found.' }, { status: 404 });
    }

    const sourceName = builtIn ? builtIn.name : String(customRow!.name);
    const sourceCategory = builtIn ? builtIn.category : String(customRow!.category);
    const sourceDescription = builtIn ? builtIn.description : String(customRow!.description);
    const sourceContent = builtIn
      ? builtIn.content
      : parseJson<JSONContent>(customRow!.content_json, FALLBACK_DOC);

    const nb = parsed.data.notebookId
      ? db
          .prepare('SELECT id, name FROM notebooks WHERE id = ? AND workspace_id = ?')
          .get(parsed.data.notebookId, workspaceId)
      : db
          .prepare('SELECT id, name FROM notebooks WHERE workspace_id = ? LIMIT 1')
          .get(workspaceId);

    if (!nb) {
      return NextResponse.json({ error: 'Target notebook not found.' }, { status: 404 });
    }

    const folder = parsed.data.folderId
      ? db
          .prepare('SELECT id, name FROM folders WHERE id = ? AND workspace_id = ?')
          .get(parsed.data.folderId, workspaceId)
      : null;

    const id = parsed.data.pageId || `p-${crypto.randomUUID()}`;
    const title = parsed.data.titleOverride?.trim() || sourceName;
    const sanitized = sanitizeTipTapContent(sourceContent);
    const preview = extractPreviewText(sanitized);
    const author = String(userRow.name);

    withTransaction(db, () => {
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
        sourceDescription,
        preview,
        String(nb.name),
        folder ? String(folder.name) : 'General',
        JSON.stringify([sourceCategory]),
        'Notes',
        0,
        'Just now',
        0,
        'Today',
        0,
        'Just now',
        'Today',
        author,
        JSON.stringify(sanitized),
        '[]',
        Date.now()
      );

      if (customRow) {
        db.prepare('UPDATE custom_templates SET uses = uses + 1 WHERE id = ? AND workspace_id = ?').run(
          String(customRow.id),
          workspaceId
        );
      }

      appendActivity(db, workspaceId, 'Created page from template', title, String(nb.id));
    });

    return NextResponse.json(
      {
        page: {
          id,
          title,
          subtitle: sourceDescription,
          preview,
          notebookId: String(nb.id),
          notebookName: String(nb.name),
          folderId: folder ? String(folder.id) : null,
          folderName: folder ? String(folder.name) : 'General',
          tags: [sourceCategory],
          pageType: 'Notes',
          favorite: false,
          editedLabel: 'Just now',
          editedOrder: 0,
          createdAt: 'Today',
          createdOrder: 0,
          lastOpenedLabel: 'Just now',
          recentGroup: 'Today',
          author,
          content: sanitized,
          comments: [],
        },
      },
      { status: 201 }
    );
  }

  const parsed = createCustomPayload.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid template payload.' },
      { status: 400 }
    );
  }

  const id = parsed.data.id || `ctpl-${crypto.randomUUID().slice(0, 10)}`;
  const rawContent: JSONContent = (parsed.data.content as JSONContent | undefined) ?? {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 1 }, content: [{ type: 'text', text: parsed.data.name.trim() }] },
      { type: 'paragraph', content: [{ type: 'text', text: parsed.data.description.trim() }] },
    ],
  };
  const cleanContent = sanitizeTipTapContent(rawContent);

  db.prepare(
    'INSERT INTO custom_templates (id, workspace_id, name, category, description, updated_label, uses, content_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    workspaceId,
    parsed.data.name.trim(),
    parsed.data.category,
    parsed.data.description.trim(),
    'Just now',
    0,
    JSON.stringify(cleanContent)
  );

  return NextResponse.json(
    {
      template: {
        id,
        name: parsed.data.name.trim(),
        category: parsed.data.category,
        description: parsed.data.description.trim(),
        updatedLabel: 'Just now',
        uses: 0,
        content: cleanContent,
      },
    },
    { status: 201 }
  );
}

export async function PATCH(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = toggleFavPayload.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid template ID.' }, { status: 400 });
  }

  const { db, workspaceId } = auth.ctx;
  const existing = db
    .prepare('SELECT 1 FROM template_favorites WHERE workspace_id = ? AND template_id = ?')
    .get(workspaceId, parsed.data.templateId);

  if (existing) {
    db.prepare('DELETE FROM template_favorites WHERE workspace_id = ? AND template_id = ?').run(
      workspaceId,
      parsed.data.templateId
    );
    return NextResponse.json({ ok: true, favorite: false });
  }

  db.prepare('INSERT INTO template_favorites (workspace_id, template_id) VALUES (?, ?)').run(
    workspaceId,
    parsed.data.templateId
  );
  return NextResponse.json({ ok: true, favorite: true });
}
