import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword, hashToken, isCsrfValid } from '@/lib/server/auth';
import { getDb } from '@/lib/server/db';

const resetPayloadSchema = z
  .object({
    token: z.string().trim().min(12, 'A valid reset token is required.'),
    password: z.string().min(8, 'Password must be at least 8 characters.'),
    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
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

  const newHash = hashPassword(parsed.data.password);
  const userId = String(tokenRow.user_id);

  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(newHash, userId);
  db.prepare('UPDATE auth_tokens SET used_at = ? WHERE id = ?').run(now, String(tokenRow.id));
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);

  return NextResponse.json({
    ok: true,
    message: 'Password updated. Please sign in with your new password.',
  });
}
