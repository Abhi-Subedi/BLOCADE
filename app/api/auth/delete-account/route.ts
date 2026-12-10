import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { buildClearSessionCookieHeader, requireAuth } from '@/lib/server/auth';
import { getGuestFallbackSnapshot, withTransaction } from '@/lib/server/db';
import { deleteSupabaseUser } from '@/lib/supabase/server';
import { isProduction } from '@/lib/server/env';
import { auditEvent } from '@/lib/server/audit';
import { getRequestId, logEvent } from '@/lib/server/logger';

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

  const { db, userId, workspaceId, userRow } = auth.ctx;
  const supabaseUserId = userRow.supabase_user_id
    ? String(userRow.supabase_user_id)
    : null;

  const requestId = getRequestId(req);
  // SEC-010: remove the Supabase identity first. If the admin call fails we
  // must not delete local data (otherwise the user reappears on next sign-in).
  if (supabaseUserId) {
    const result = await deleteSupabaseUser(supabaseUserId);
    if (!result.ok) {
      if (result.skipped) {
        if (isProduction()) {
          logEvent('error', 'supabase_admin_delete_unconfigured', { requestId, userId });
          return NextResponse.json(
            { error: 'Account deletion is temporarily unavailable. Please contact support.' },
            { status: 500 }
          );
        }
      } else {
        logEvent('error', 'supabase_admin_delete_failed', { requestId, userId });
        return NextResponse.json(
          {
            error:
              'Could not delete the Supabase identity. Your local data was not removed. Please try again.',
          },
          { status: 502 }
        );
      }
    }
  }

  withTransaction(db, () => {
    auditEvent(db, {
      userId,
      workspaceId,
      event: 'account.deleted',
      detail: { provider: supabaseUserId ? 'supabase' : 'local' },
    });
    // FK cascades remove workspaces, sessions, auth tokens, and content.
    db.prepare('DELETE FROM users WHERE id = ?').run(userId);
  });

  const res = NextResponse.json({
    ok: true,
    authenticated: false,
    snapshot: getGuestFallbackSnapshot(),
  });
  res.headers.append('Set-Cookie', buildClearSessionCookieHeader());
  return res;
}
