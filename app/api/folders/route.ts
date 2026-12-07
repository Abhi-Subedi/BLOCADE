import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createFolderSchema } from '@/lib/validations';
import { requireAuth } from '@/lib/server/auth';
import { appendActivity, slugifyText } from '@/lib/server/db';

import { z } from 'zod';

const createFolderPayloadSchema = createFolderSchema.extend({
  id: z.string().regex(/^[a-zA-Z0-9_-]{3,48}$/).optional(),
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

  const parsed = createFolderPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid folder data.' },
      { status: 400 }
    );
  }

  const { db, workspaceId } = auth.ctx;
  const nb = db
    .prepare('SELECT id FROM notebooks WHERE id = ? AND workspace_id = ?')
    .get(parsed.data.notebookId, workspaceId);

  if (!nb) {
    return NextResponse.json({ error: 'Target notebook not found.' }, { status: 404 });
  }

  const existingRows = db
    .prepare('SELECT slug FROM folders WHERE workspace_id = ?')
    .all(workspaceId);
  const existingSlugs = new Set(existingRows.map((r) => String(r.slug)));
  const baseSlug = slugifyText(parsed.data.name);
  const slug = existingSlugs.has(baseSlug) ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

  const id = parsed.data.id || `f-${crypto.randomUUID().slice(0, 10)}`;
  const description =
    parsed.data.description?.trim() || 'Structured folder for grouped pages.';

  db.prepare(
    'INSERT INTO folders (id, workspace_id, notebook_id, slug, name, description, icon, last_edited) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    workspaceId,
    parsed.data.notebookId,
    slug,
    parsed.data.name.trim(),
    description,
    'folder',
    'Just now'
  );

  appendActivity(db, workspaceId, 'Created folder', parsed.data.name.trim(), parsed.data.notebookId, id);

  return NextResponse.json(
    {
      folder: {
        id,
        slug,
        notebookId: parsed.data.notebookId,
        name: parsed.data.name.trim(),
        description,
        icon: 'folder',
        lastEdited: 'Just now',
      },
    },
    { status: 201 }
  );
}
