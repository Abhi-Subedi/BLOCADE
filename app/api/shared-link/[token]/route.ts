import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!token || token.length < 8) {
    return NextResponse.json({ error: 'Invalid share token.' }, { status: 400 });
  }

  const db = getDb();
  const row = db
    .prepare('SELECT id, title, kind, permission, link_access, shared_date FROM shared_items WHERE share_token = ?')
    .get(token);

  if (!row) {
    return NextResponse.json({ error: 'Shared document link not found.' }, { status: 404 });
  }

  if (String(row.link_access) !== 'anyone') {
    return NextResponse.json(
      { error: 'This link is restricted to invited collaborators.' },
      { status: 403 }
    );
  }

  return NextResponse.json({
    ok: true,
    share: {
      id: String(row.id),
      title: String(row.title),
      kind: String(row.kind),
      permission: String(row.permission),
      sharedDate: String(row.shared_date),
    },
  });
}
