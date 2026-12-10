import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { withTransaction } from '@/lib/server/db';

const patchFolderSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  targetNotebookId: z.string().min(1).optional(),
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

  const parsed = patchFolderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid folder update.' }, { status: 400 });
  }

  const { db, workspaceId } = auth.ctx;
  const folderRow = db
    .prepare('SELECT * FROM folders WHERE id = ? AND workspace_id = ?')
    .get(id, workspaceId);

  if (!folderRow) {
    return NextResponse.json({ error: 'Folder not found.' }, { status: 404 });
  }

  withTransaction(db, () => {
    if (parsed.data.name) {
      db.prepare('UPDATE folders SET name = ?, last_edited = ? WHERE id = ? AND workspace_id = ?').run(
        parsed.data.name,
        'Just now',
        id,
        workspaceId
      );
      db.prepare('UPDATE pages SET folder_name = ? WHERE folder_id = ? AND workspace_id = ?').run(
        parsed.data.name,
        id,
        workspaceId
      );
    }

    if (parsed.data.targetNotebookId) {
      const nb = db
        .prepare('SELECT id, name FROM notebooks WHERE id = ? AND workspace_id = ?')
        .get(parsed.data.targetNotebookId, workspaceId);
      if (nb) {
        db.prepare(
          'UPDATE folders SET notebook_id = ?, last_edited = ? WHERE id = ? AND workspace_id = ?'
        ).run(String(nb.id), 'Just now', id, workspaceId);
        db.prepare(
          'UPDATE pages SET notebook_id = ?, notebook_name = ? WHERE folder_id = ? AND workspace_id = ?'
        ).run(String(nb.id), String(nb.name), id, workspaceId);
      }
    }
  });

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

  const deleted = withTransaction(db, () => {
    db.prepare(
      'UPDATE pages SET folder_id = NULL, folder_name = ? WHERE folder_id = ? AND workspace_id = ?'
    ).run('General', id, workspaceId);

    const result = db
      .prepare('DELETE FROM folders WHERE id = ? AND workspace_id = ?')
      .run(id, workspaceId);

    return Number(result.changes) > 0;
  });

  if (!deleted) {
    return NextResponse.json({ error: 'Folder not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
