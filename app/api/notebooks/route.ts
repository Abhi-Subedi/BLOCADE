import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { createNotebookSchema } from '@/lib/validations';
import { requireAuth } from '@/lib/server/auth';
import { appendActivity, slugifyText } from '@/lib/server/db';

import { z } from 'zod';

const createNotebookPayloadSchema = createNotebookSchema.extend({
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

  const parsed = createNotebookPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid notebook data.' },
      { status: 400 }
    );
  }

  const { db, workspaceId, userRow } = auth.ctx;
  const existingRows = db
    .prepare('SELECT slug FROM notebooks WHERE workspace_id = ?')
    .all(workspaceId);
  const existingSlugs = new Set(existingRows.map((r) => String(r.slug)));
  const baseSlug = slugifyText(parsed.data.name);
  const slug = existingSlugs.has(baseSlug) ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

  const id = parsed.data.id || `nb-${crypto.randomUUID().slice(0, 10)}`;
  const description =
    parsed.data.description?.trim() || 'Organized notebook for pages and folders.';
  const owner = String(userRow.name);

  db.prepare(
    'INSERT INTO notebooks (id, workspace_id, slug, name, description, icon, created_at, owner, last_activity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    id,
    workspaceId,
    slug,
    parsed.data.name.trim(),
    description,
    parsed.data.icon,
    'Today',
    owner,
    'Just now'
  );

  appendActivity(db, workspaceId, 'Created notebook', parsed.data.name.trim(), id);

  return NextResponse.json(
    {
      notebook: {
        id,
        slug,
        name: parsed.data.name.trim(),
        description,
        icon: parsed.data.icon,
        createdAt: 'Today',
        owner,
        lastActivity: 'Just now',
      },
    },
    { status: 201 }
  );
}
