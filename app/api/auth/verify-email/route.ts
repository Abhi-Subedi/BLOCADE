import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { getAuthContext, hashToken, isCsrfValid, requireAuth } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { dispatchTransactionalEmail } from '@/lib/server/mailer';
import { getAuthProvider } from '@/lib/server/env';
import { enforceRateLimit } from '@/lib/server/rate-limit';

const verifySchema = z.object({
  action: z.enum(['verify', 'resend']).default('verify'),
  token: z.string().trim().optional(),
});

export async function POST(req: NextRequest) {
  // SEC-002: local verification flows are only available in local mode.
  if (getAuthProvider() !== 'local') {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const rate = enforceRateLimit(req, {
    key: 'auth:verify-email',
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: 'Too many verification attempts. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } }
    );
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

  const parsed = verifySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid verification payload.' }, { status: 400 });
  }

  const db = getDb();

  if (parsed.data.action === 'resend') {
    const auth = requireAuth(req, db);
    if (!auth.ok) return auth.response;

    const rawToken = crypto.randomBytes(24).toString('hex');
    db.prepare(
      'INSERT INTO auth_tokens (id, user_id, token_hash, kind, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      `tok-${crypto.randomUUID()}`,
      auth.ctx.userId,
      hashToken(rawToken),
      'verify_email',
      Date.now() + 1000 * 60 * 60 * 24,
      Date.now()
    );

    const delivery = await dispatchTransactionalEmail({
      to: String(auth.ctx.userRow.email),
      subject: 'Verify your Blocera account',
      text: `Your Blocera email verification code is: ${rawToken}`,
      previewToken: rawToken,
    });

    return NextResponse.json({ ok: true, delivery });
  }

  const rawToken = parsed.data.token?.trim();
  if (!rawToken) {
    return NextResponse.json(
      { error: 'Verification code is required.' },
      { status: 400 }
    );
  }

  const tokenHash = hashToken(rawToken);
  const now = Date.now();
  const row = db
    .prepare(
      'SELECT * FROM auth_tokens WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?'
    )
    .get(tokenHash, 'verify_email', now);

  if (!row) {
    // Also check if an authenticated user submitted an already-verified session
    const ctx = getAuthContext(req, db);
    if (ctx && Number(ctx.userRow.email_verified) === 1) {
      return NextResponse.json({ ok: true, emailVerified: true });
    }
    return NextResponse.json(
      { error: 'Verification code is invalid or expired.' },
      { status: 400 }
    );
  }

  db.prepare('UPDATE users SET email_verified = 1 WHERE id = ?').run(String(row.user_id));
  db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(now, String(row.id));

  return NextResponse.json({ ok: true, emailVerified: true });
}
