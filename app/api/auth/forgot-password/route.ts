import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashToken, isCsrfValid } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { dispatchTransactionalEmail, type EmailDispatchResult } from '@/lib/server/mailer';
import { getAuthProvider } from '@/lib/server/env';
import { enforceRateLimit } from '@/lib/server/rate-limit';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

const GENERIC_MESSAGE =
  'If an account matches that email, password reset instructions have been issued.';

export async function POST(req: NextRequest) {
  // SEC-002: local reset flows are only available in local mode.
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

  const parsed = forgotSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid email address.' },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();

  const rate = enforceRateLimit(req, {
    key: `auth:forgot:${email}`,
    limit: 5,
    windowMs: 15 * 60 * 1000,
  });
  if (!rate.ok) {
    return NextResponse.json(
      { error: 'Too many password reset requests. Please try again later.' },
      { status: 429, headers: { 'Retry-After': String(rate.retryAfter) } }
    );
  }

  const db = getDb();
  const userRow = db
    .prepare('SELECT id, email, auth_provider FROM users WHERE LOWER(email) = LOWER(?) LIMIT 1')
    .get(email);

  let delivery: EmailDispatchResult = {
    delivered: false,
    mode: 'preview',
  };

  // SEC-001 / SEC-010: never issue local reset tokens for Supabase identities.
  const isSupabaseIdentity =
    userRow != null && String(userRow.auth_provider || 'local') === 'supabase';

  if (userRow && !isSupabaseIdentity) {
    const rawToken = crypto.randomBytes(24).toString('hex');
    db.prepare(
      'INSERT INTO auth_tokens (id, user_id, token_hash, kind, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(
      `tok-${crypto.randomUUID()}`,
      String(userRow.id),
      hashToken(rawToken),
      'reset_password',
      Date.now() + 1000 * 60 * 30, // 30 minutes
      Date.now()
    );

    delivery = await dispatchTransactionalEmail({
      to: email,
      subject: 'Reset your Blocera password',
      text: `Use this password reset token within 30 minutes: ${rawToken}`,
      previewToken: rawToken,
    });
  }

  // SEC-001: preview tokens are only exposed in non-production when explicitly
  // enabled; otherwise the response is identical for existing/missing emails.
  const previewEnabled =
    process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_TOKEN_PREVIEW === '1';

  if (previewEnabled) {
    return NextResponse.json({ ok: true, message: GENERIC_MESSAGE, delivery });
  }

  return NextResponse.json({ ok: true, message: GENERIC_MESSAGE });
}
