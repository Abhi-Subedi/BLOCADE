import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword, hashToken, isCsrfValid } from '@/lib/server/auth';
import { getDb, withTransaction } from '@/lib/server/db';
import { passwordSchema } from '@/lib/validations';
import { getAuthProvider } from '@/lib/server/env';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { auditEvent } from '@/lib/server/audit';

const resetPayloadSchema = z
  .object({
    token: z.string().trim().min(12, 'A valid reset token is required.'),
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export async function POST(req: NextRequest) {
  // SEC-002: local reset flows are only available in local mode.
  if (getAuthProvider() !== 'local') {
    return NextResponse.json({ error: 'Not found.' }, { status: 404 });
  }

  const rate = enforceRateLimit(req, {
    key: 'auth:reset-password',
    limit: 10,
    windowMs: 15 * 60 * 1000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: 'Too many password reset attempts. Please try again later.' },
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

  const parsed = resetPayloadSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid password reset fields.' },
      { status: 400 }
    );
  }

  const db = getDb();
  const tokenHash = hashToken(parsed.data.token);
  const now = Date.now();

  const tokenRow = db
    .prepare(
      'SELECT * FROM auth_tokens WHERE token_hash = ? AND kind = ? AND used_at IS NULL AND expires_at > ?'
    )
    .get(tokenHash, 'reset_password', now);

  if (!tokenRow) {
    return NextResponse.json(
      { error: 'This password reset token is invalid or has expired.' },
      { status: 400 }
    );
  }

  const userId = String(tokenRow.user_id);
  const userRow = db
    .prepare('SELECT id, auth_provider FROM users WHERE id = ?')
    .get(userId) as { id: string; auth_provider?: string } | undefined;

  if (!userRow) {
    db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(now, String(tokenRow.id));
    return NextResponse.json(
      { error: 'This password reset token is invalid or has expired.' },
      { status: 400 }
    );
  }

  // SEC-010: Supabase users can never set a local password.
  if (String(userRow.auth_provider || 'local') === 'supabase') {
    db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(now, String(tokenRow.id));
    return NextResponse.json(
      { error: 'Supabase-authenticated accounts must reset their password via Supabase Auth.' },
      { status: 400 }
    );
  }

  const newHash = hashPassword(parsed.data.password);

  withTransaction(db, () => {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, userId);
    db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(now, String(tokenRow.id));
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
    auditEvent(db, {
      userId,
      event: 'auth.password_reset_completed',
      detail: { method: 'reset_token' },
    });
  });

  return NextResponse.json({
    ok: true,
    message: 'Password updated. Please sign in with your new password.',
  });
}
