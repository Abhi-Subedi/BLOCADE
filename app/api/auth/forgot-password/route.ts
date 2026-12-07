import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashToken, isCsrfValid } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';
import { dispatchTransactionalEmail } from '@/lib/server/mailer';

const forgotSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
});

export async function POST(req: NextRequest) {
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
  const db = getDb();
  const userRow = db.prepare('SELECT id, email FROM users WHERE email = ?').get(email);

  let delivery: { delivered: boolean; mode: 'smtp' | 'preview'; previewToken?: string } = {
    delivered: false,
    mode: 'preview',
  };

  if (userRow) {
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

  // Always return generic acceptance message to prevent user enumeration when SMTP is enabled
  return NextResponse.json({
    ok: true,
    message: 'If an account matches that email, password reset instructions have been issued.',
    delivery: delivery.mode === 'preview' ? delivery : { delivered: true, mode: 'smtp' },
  });
}
