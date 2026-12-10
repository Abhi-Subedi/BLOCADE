import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import type { JSONContent } from '@tiptap/core';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { extractPreviewText, parseJson, sanitizeTipTapContent } from '@/lib/server/db';
import { readJsonBodyWithLimit } from '@/lib/server/request';
import type { PageDocument } from '@/types/blocera';

const FALLBACK_DOC: JSONContent = { type: 'doc', content: [] };

const patchPageSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  subtitle: z.string().trim().max(300).optional(),
  preview: z.string().trim().max(300).optional(),
  tags: z.array(z.string().trim().max(40)).max(20).optional(),
  pageType: z.enum(['Lecture', 'Practical', 'Reference', 'Notes', 'Strategy']).optional(),
  notebookId: z.string().min(1).optional(),
  folderId: z.string().nullable().optional(),
  favorite: z.boolean().optional(),
  toggleFavorite: z.boolean().optional(),
  markOpened: z.boolean().optional(),
  commentBody: z.string().trim().min(1).max(600).optional(),
  content: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { db, workspaceId } = auth.ctx;
  const row = db
    .prepare('SELECT * FROM pages WHERE id = ? AND workspace_id = ?')
    .get(id, workspaceId);

  if (!row) {
    return NextResponse.json({ error: 'Page not found.' }, { status: 404 });
  }

  return NextResponse.json({
    page: {
      id: String(row.id),
      title: String(row.title),
      subtitle: String(row.subtitle),
      preview: String(row.preview),
      notebookId: String(row.notebook_id),
      notebookName: String(row.notebook_name),
      folderId: row.folder_id ? String(row.folder_id) : null,
      folderName: String(row.folder_name),
      tags: parseJson<string[]>(row.tags_json, []),
      pageType: String(row.page_type) as PageDocument['pageType'],
      favorite: Number(row.favorite) === 1,
      editedLabel: String(row.edited_label),
      editedOrder: Number(row.edited_order),
      createdAt: String(row.created_at),
      createdOrder: Number(row.created_order),
      lastOpenedLabel: String(row.last_opened_label),
      recentGroup: String(row.recent_group) as PageDocument['recentGroup'],
      author: String(row.author),
      content: parseJson<JSONContent>(row.content_json, FALLBACK_DOC),
      comments: parseJson<PageDocument['comments']>(row.comments_json, []),
    },
  });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const bodyResult = await readJsonBodyWithLimit(req);
  if (!bodyResult.ok) return bodyResult.response;
  const body = bodyResult.data;

  const parsed = patchPageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid page update.' },
      { status: 400 }
    );
  }

  const { db, workspaceId, userRow } = auth.ctx;
  const pageRow = db
    .prepare('SELECT * FROM pages WHERE id = ? AND workspace_id = ?')
    .get(id, workspaceId);

  if (!pageRow) {
    return NextResponse.json({ error: 'Page not found.' }, { status: 404 });
  }

  const data = parsed.data;

  if (data.markOpened) {
    db.prepare(
      'UPDATE pages SET last_opened_label = ?, recent_group = ? WHERE id = ? AND workspace_id = ?'
    ).run('Just now', 'Today', id, workspaceId);
    return NextResponse.json({ ok: true });
  }

  if (data.toggleFavorite) {
    const nextFav = Number(pageRow.favorite) === 1 ? 0 : 1;
    db.prepare('UPDATE pages SET favorite = ? WHERE id = ? AND workspace_id = ?').run(
      nextFav,
      id,
      workspaceId
    );
    return NextResponse.json({ ok: true, favorite: nextFav === 1 });
  }

  if (data.commentBody) {
    const comments = parseJson<PageDocument['comments']>(pageRow.comments_json, []);
    const newComment = {
      id: `c-${crypto.randomUUID().slice(0, 8)}`,
      author: String(userRow.name),
      body: data.commentBody,
      createdAt: 'Just now',
    };
    const nextComments = [...comments, newComment];
    db.prepare('UPDATE pages SET comments_json = ? WHERE id = ? AND workspace_id = ?').run(
      JSON.stringify(nextComments),
      id,
      workspaceId
    );
    return NextResponse.json({ ok: true, comment: newComment });
  }

  let nextNbId = String(pageRow.notebook_id);
  let nextNbName = String(pageRow.notebook_name);
  if (data.notebookId) {
    const nb = db
      .prepare('SELECT id, name FROM notebooks WHERE id = ? AND workspace_id = ?')
      .get(data.notebookId, workspaceId);
    if (!nb) {
      return NextResponse.json({ error: 'Target notebook not found.' }, { status: 404 });
    }
    nextNbId = String(nb.id);
    nextNbName = String(nb.name);
  }

  let nextFolderId = pageRow.folder_id ? String(pageRow.folder_id) : null;
  let nextFolderName = String(pageRow.folder_name);
  if (data.folderId !== undefined) {
    if (data.folderId === null) {
      nextFolderId = null;
      nextFolderName = 'General';
    } else {
      const folder = db
        .prepare('SELECT id, name FROM folders WHERE id = ? AND workspace_id = ?')
        .get(data.folderId, workspaceId);
      if (folder) {
        nextFolderId = String(folder.id);
        nextFolderName = String(folder.name);
      }
    }
  }

  const sanitizedContent = data.content
    ? sanitizeTipTapContent(data.content as JSONContent)
    : null;
  const nextPreview = sanitizedContent
    ? extractPreviewText(sanitizedContent)
    : data.preview ?? String(pageRow.preview);

  db.prepare(`
    UPDATE pages SET
      title = COALESCE(?, title),
      subtitle = COALESCE(?, subtitle),
      preview = ?,
      notebook_id = ?,
      notebook_name = ?,
      folder_id = ?,
      folder_name = ?,
      tags_json = COALESCE(?, tags_json),
      page_type = COALESCE(?, page_type),
      favorite = COALESCE(?, favorite),
      content_json = COALESCE(?, content_json),
      edited_label = 'Just now',
      edited_order = 0,
      last_opened_label = 'Just now',
      recent_group = 'Today',
      updated_at = ?
    WHERE id = ? AND workspace_id = ?
  `).run(
    data.title ?? null,
    data.subtitle ?? null,
    nextPreview,
    nextNbId,
    nextNbName,
    nextFolderId,
    nextFolderName,
    data.tags ? JSON.stringify(data.tags) : null,
    data.pageType ?? null,
    data.favorite === undefined ? null : data.favorite ? 1 : 0,
    sanitizedContent ? JSON.stringify(sanitizedContent) : null,
    Date.now(),
    id,
    workspaceId
  );

  return NextResponse.json({ ok: true, preview: nextPreview });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const { db, workspaceId } = auth.ctx;

  const result = db
    .prepare('DELETE FROM pages WHERE id = ? AND workspace_id = ?')
    .run(id, workspaceId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: 'Page not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
