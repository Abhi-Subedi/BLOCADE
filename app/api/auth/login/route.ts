import { NextRequest, NextResponse } from 'next/server';
import { signInSchema } from '@/lib/validations';
import {
  buildSessionCookieHeader,
  createSession,
  isCsrfValid,
  verifyPassword,
} from '@/lib/server/auth';
import { getDb, getWorkspaceSnapshot } from '@/lib/server/db';
import { getLaunchCapabilities } from '@/lib/server/mailer';
import { getAuthProvider } from '@/lib/server/env';
import { getRequestId, logEvent } from '@/lib/server/logger';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { auditEvent } from '@/lib/server/audit';

export async function POST(req: NextRequest) {
  // SEC-002: local password auth is only available in local mode.
  if (getAuthProvider() !== 'local') {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  if (!isCsrfValid(req)) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = signInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid sign-in credentials.' },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();

  const rate = enforceRateLimit(req, {
    key: `auth:login:${email}`,
    limit: 10,
    windowMs: 10 * 60 * 1000,
  });
  const requestId = getRequestId(req);
  if (!rate.ok) {
    logEvent('warn', 'auth_login_rate_limited', { requestId });
    return NextResponse.json(
      { error: 'Too many sign-in attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } }
    );
  }

  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!userRow || !verifyPassword(parsed.data.password, String(userRow.password_hash))) {
    auditEvent(db, {
      userId: userRow ? String(userRow.id) : undefined,
      event: 'auth.login_failed',
      detail: { method: 'password' },
    });
    return NextResponse.json(
      { error: 'Invalid email or password.' },
      { status: 401 }
    );
  }

  const wsRow = db
    .prepare('SELECT id FROM workspaces WHERE owner_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(String(userRow.id));

  if (!wsRow) {
    return NextResponse.json(
      { error: 'Workspace not found for this account.' },
      { status: 404 }
    );
  }

  const { signedToken } = createSession(db, String(userRow.id));
  const snapshot = getWorkspaceSnapshot(db, String(wsRow.id), userRow);

  auditEvent(db, {
    userId: String(userRow.id),
    workspaceId: String(wsRow.id),
    event: 'auth.login_succeeded',
    detail: { method: 'password' },
  });

  const payload: Record<string, unknown> = {
    authenticated: true,
    capabilities: getLaunchCapabilities(),
    snapshot,
  };
  // SEC-009: never expose the session token in production browser responses.
  if (process.env.NODE_ENV !== 'production') {
    payload.sessionToken = signedToken;
  }

  const res = NextResponse.json(payload);
  res.headers.append('Set-Cookie', buildSessionCookieHeader(signedToken));
  return res;
}
