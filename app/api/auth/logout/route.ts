import { NextRequest, NextResponse } from 'next/server';
import {
  buildClearSessionCookieHeader,
  getAuthContext,
  isCsrfValid,
} from '@/lib/server/auth';
import { getGuestFallbackSnapshot } from '@/lib/server/db';

export async function POST(req: NextRequest) {
  if (!isCsrfValid(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  const ctx = getAuthContext(req);
  if (ctx) {
    ctx.db.prepare('DELETE FROM sessions WHERE id = ?').run(ctx.sessionId);
  }

  const res = NextResponse.json({
    authenticated: false,
    snapshot: getGuestFallbackSnapshot(),
  });
  res.headers.append('Set-Cookie', buildClearSessionCookieHeader());
  return res;
}
