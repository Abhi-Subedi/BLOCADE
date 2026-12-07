import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { buildClearSessionCookieHeader, requireAuth } from '@/lib/server/auth';
import { getPublicStarterSnapshot } from '@/lib/server/db';

const deleteAccountSchema = z.object({
  confirmation: z.literal('DELETE'),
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

  const parsed = deleteAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Type DELETE to confirm account removal.' },
      { status: 400 }
    );
  }

  // Cascade deletes workspaces, notebooks, folders, pages, tokens, and sessions
  auth.ctx.db.prepare('DELETE FROM users WHERE id = ?').run(auth.ctx.userId);

  const res = NextResponse.json({
    ok: true,
    authenticated: false,
    snapshot: getPublicStarterSnapshot(),
  });
  res.headers.append('Set-Cookie', buildClearSessionCookieHeader());
  return res;
}
