import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { enforceRateLimit } from '@/lib/server/rate-limit';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const rate = enforceRateLimit(req, {
    key: 'public:shared-link',
    limit: 60,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: 'Too many shared-link requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } }
    );
  }

  const { token } = await context.params;
  if (!token || token.length < 8 || token.length > 128) {
    return NextResponse.json({ error: 'Invalid share token.' }, { status: 400 });
  }

  const db = getDb();
  const row = db
    .prepare(
      'SELECT id, title, kind, permission, link_access, shared_date, expires_at FROM shared_items WHERE share_token = ?'
    )
    .get(token);

  if (!row) {
    return NextResponse.json({ error: 'Shared document link not found.' }, { status: 404 });
  }

  if (row.expires_at != null && Number(row.expires_at) < Date.now()) {
    return NextResponse.json({ error: 'This shared link has expired.' }, { status: 410 });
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
