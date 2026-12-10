import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { withTransaction } from '@/lib/server/db';

const patchNotebookSchema = z.object({
  name: z.string().trim().min(2, 'Notebook name must be at least 2 characters').max(60),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = patchNotebookSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid notebook name.' },
      { status: 400 }
    );
  }

  const { db, workspaceId } = auth.ctx;
  const updated = withTransaction(db, () => {
    const result = db
      .prepare('UPDATE notebooks SET name = ?, last_activity = ? WHERE id = ? AND workspace_id = ?')
      .run(parsed.data.name, 'Just now', id, workspaceId);

    if (Number(result.changes) === 0) {
      return false;
    }

    db.prepare('UPDATE pages SET notebook_name = ? WHERE notebook_id = ? AND workspace_id = ?').run(
      parsed.data.name,
      id,
      workspaceId
    );
    return true;
  });

  if (!updated) {
    return NextResponse.json({ error: 'Notebook not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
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
    .prepare('DELETE FROM notebooks WHERE id = ? AND workspace_id = ?')
    .run(id, workspaceId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: 'Notebook not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
