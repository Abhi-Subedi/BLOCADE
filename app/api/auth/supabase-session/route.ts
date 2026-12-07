import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { verifySupabaseAccessToken } from '@/lib/supabase/server';
import { buildSessionCookieHeader, createSession } from '@/lib/server/auth';
import { ensureSupabaseUserWorkspace, getDb, getWorkspaceSnapshot } from '@/lib/server/db';
import { getLaunchCapabilities } from '@/lib/server/mailer';

const exchangeSchema = z.object({
  accessToken: z.string().min(10, 'Supabase access token is required.'),
});

export async function POST(req: NextRequest) {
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

  const db = getDb();
  const { userRow, workspaceId, isNewAccount } = ensureSupabaseUserWorkspace(db, verifiedUser);
  const snapshot = getWorkspaceSnapshot(db, workspaceId, userRow);
  if (!snapshot) {
    return NextResponse.json(
      { error: 'Could not initialize workspace for verified Supabase user.' },
      { status: 500 }
    );
  }

  const session = createSession(db, String(userRow.id));
  const res = NextResponse.json({
    authenticated: true,
    isNewAccount,
    needsFirstAccount: false,
    capabilities: getLaunchCapabilities(),
    snapshot,
    sessionToken: session.signedToken,
  });

  res.headers.set('Set-Cookie', buildSessionCookieHeader(session.signedToken));
  return res;
}
