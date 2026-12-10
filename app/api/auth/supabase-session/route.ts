import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import { buildSessionCookieHeader, createSession, isCsrfValid } from '@/lib/server/auth';
import {
  IdentityConflictError,
  ensureSupabaseUserWorkspace,
  getDb,
  getWorkspaceSnapshot,
} from '@/lib/server/db';
import { getLaunchCapabilities } from '@/lib/server/mailer';
import { getAuthProvider } from '@/lib/server/env';
import { getRequestId, logEvent, reportServerError } from '@/lib/server/logger';
import { enforceRateLimit } from '@/lib/server/rate-limit';

const exchangeSchema = z.object({
  accessToken: z.string().min(10, 'Supabase access token is required.'),
});

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);

  // SEC-002: Supabase exchange is only available in Supabase mode.
  if (getAuthProvider() !== 'supabase') {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  // SEC-004: reject login-CSRF / cross-origin exchanges before doing any work.
  if (!isCsrfValid(req)) {
    return NextResponse.json(
      { error: 'Cross-site request validation failed.' },
      { status: 403 }
    );
  }

  const rate = enforceRateLimit(req, {
    key: 'auth:supabase-session',
    limit: 20,
    windowMs: 10 * 60 * 1000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: 'Too many session exchanges. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase Auth is not configured on this server.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = exchangeSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid Supabase session payload.' },
      { status: 400 }
    );
  }

  const verifiedUser = await verifySupabaseAccessToken(parsed.data.accessToken);
  if (!verifiedUser) {
    return NextResponse.json(
      { error: 'Invalid or expired Supabase access token.' },
      { status: 401 }
    );
  }

  // SEC-011: require a verified Supabase email before provisioning.
  if (!verifiedUser.emailVerified) {
    return NextResponse.json(
      { error: 'Email verification required.', code: 'verification_required' },
      { status: 403 }
    );
  }

  const db = getDb();

  let provisioned: ReturnType<typeof ensureSupabaseUserWorkspace>;
  try {
    provisioned = ensureSupabaseUserWorkspace(db, verifiedUser);
  } catch (error) {
    if (error instanceof IdentityConflictError) {
      logEvent('warn', 'supabase_identity_conflict', { requestId });
      return NextResponse.json(
        { error: error.message, code: 'identity_conflict' },
        { status: 409 }
      );
    }
    reportServerError(error, { requestId, route: '/api/auth/supabase-session' });
    return NextResponse.json(
      { error: 'Could not initialize workspace session.' },
      { status: 500 }
    );
  }

  const { userRow, workspaceId, isNewAccount } = provisioned;
  const snapshot = getWorkspaceSnapshot(db, workspaceId, userRow);
  if (!snapshot) {
    return NextResponse.json(
      { error: 'Could not initialize workspace for verified Supabase user.' },
      { status: 500 }
    );
  }

  const session = createSession(db, String(userRow.id));

  const payload: Record<string, unknown> = {
    authenticated: true,
    isNewAccount,
    needsFirstAccount: false,
    capabilities: getLaunchCapabilities(),
    snapshot,
  };
  // SEC-009: never expose the session token in production browser responses.
  if (process.env.NODE_ENV !== 'production') {
    payload.sessionToken = session.signedToken;
  }

  const res = NextResponse.json(payload);
  res.headers.set('Set-Cookie', buildSessionCookieHeader(session.signedToken));
  return res;
}
