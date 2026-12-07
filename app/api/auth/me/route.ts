import { NextRequest, NextResponse } from 'next/server';
import { getAuthContext } from '@/lib/server/auth';
import {
  getDb,
  getPublicStarterSnapshot,
  getUserCount,
  getWorkspaceSnapshot,
} from '@/lib/server/db';
import { getLaunchCapabilities } from '@/lib/server/mailer';

export async function GET(req: NextRequest) {
  const db = getDb();
  const ctx = getAuthContext(req, db);
  const needsFirstAccount = getUserCount(db) === 0;
  const capabilities = getLaunchCapabilities();

  if (!ctx) {
    return NextResponse.json({
      authenticated: false,
      needsFirstAccount,
      capabilities,
      snapshot: getPublicStarterSnapshot(),
    });
  }

  const snapshot = getWorkspaceSnapshot(db, ctx.workspaceId, ctx.userRow);
  if (!snapshot) {
    return NextResponse.json(
      {
        authenticated: false,
        needsFirstAccount,
        capabilities,
        snapshot: getPublicStarterSnapshot(),
      },
      { status: 200 }
    );
  }

  return NextResponse.json({
    authenticated: true,
    needsFirstAccount: false,
    capabilities,
    snapshot,
  });
}
