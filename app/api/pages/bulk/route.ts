import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';

const bulkSchema = z.object({
  action: z.enum(['delete', 'favorite', 'add-tag']),
  ids: z.array(z.string().min(1)).min(1).max(200),
  favorite: z.boolean().optional(),
  tag: z.string().trim().min(1).max(40).optional(),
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

  const parsed = bulkSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid bulk operation.' }, { status: 400 });
  }

  const { db, workspaceId } = auth.ctx;
  const { action, ids, favorite, tag } = parsed.data;

  if (action === 'delete') {
    const del = db.prepare('DELETE FROM pages WHERE id = ? AND workspace_id = ?');
    for (const id of ids) {
      del.run(id, workspaceId);
    }
    return NextResponse.json({ ok: true });
  }

  if (action === 'favorite') {
    const upd = db.prepare('UPDATE pages SET favorite = ? WHERE id = ? AND workspace_id = ?');
    for (const id of ids) {
      upd.run(favorite ? 1 : 0, id, workspaceId);
    }
    return NextResponse.json({ ok: true });
  }

  if (action === 'add-tag' && tag) {
    const sel = db.prepare('SELECT tags_json FROM pages WHERE id = ? AND workspace_id = ?');
    const upd = db.prepare('UPDATE pages SET tags_json = ? WHERE id = ? AND workspace_id = ?');
    for (const id of ids) {
      const row = sel.get(id, workspaceId);
      if (!row) continue;
      const tags = JSON.parse(String(row.tags_json)) as string[];
      if (!tags.includes(tag)) {
        upd.run(JSON.stringify([...tags, tag]), id, workspaceId);
      }
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unsupported bulk action.' }, { status: 400 });
}
