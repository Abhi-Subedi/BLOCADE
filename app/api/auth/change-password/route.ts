import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { hashPassword, requireAuth, verifyPassword } from '@/lib/server/auth';

const changePwdSchema = z.object({
  currentPassword: z.string().min(6, 'Current password is required.'),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters.')
    .regex(/[0-9]/, 'Include at least one number.'),
});

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = changePwdSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid password fields.' },
      { status: 400 }
    );
  }

  if (String(auth.ctx.userRow.auth_provider || 'local') === 'supabase') {
    return NextResponse.json(
      { error: 'Supabase-authenticated accounts must change their password via Supabase Auth.' },
      { status: 400 }
    );
  }

  const storedHash = String(auth.ctx.userRow.password_hash);
  if (!verifyPassword(parsed.data.currentPassword, storedHash)) {
    return NextResponse.json(
      { error: 'Current password is incorrect.' },
      { status: 401 }
    );
  }

  const nextHash = hashPassword(parsed.data.newPassword);
  auth.ctx.db
    .prepare('UPDATE users SET password_hash = ? WHERE id = ?')
    .run(nextHash, auth.ctx.userId);

  return NextResponse.json({ ok: true, message: 'Password updated successfully.' });
}
