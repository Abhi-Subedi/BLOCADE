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

  const parsed = signInSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid sign-in credentials.' },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const db = getDb();

  const userRow = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!userRow || !verifyPassword(parsed.data.password, String(userRow.password_hash))) {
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

  const res = NextResponse.json({
    authenticated: true,
    sessionToken: signedToken,
    capabilities: getLaunchCapabilities(),
    snapshot,
  });
  res.headers.append('Set-Cookie', buildSessionCookieHeader(signedToken));
  return res;
}
