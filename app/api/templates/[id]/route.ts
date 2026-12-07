import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/server/auth';

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const result = auth.ctx.db
    .prepare('DELETE FROM custom_templates WHERE id = ? AND workspace_id = ?')
    .run(id, auth.ctx.workspaceId);

  if (Number(result.changes) === 0) {
    return NextResponse.json({ error: 'Custom template not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
