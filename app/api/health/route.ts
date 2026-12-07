import { NextResponse } from 'next/server';
import { getDb, getUserCount } from '@/lib/server/db';
import { getLaunchCapabilities } from '@/lib/server/mailer';

export async function GET() {
  try {
    const db = getDb();
    const userCount = getUserCount(db);
    const capabilities = getLaunchCapabilities();

    return NextResponse.json({
      ok: true,
      database: 'sqlite',
      authProvider: capabilities.authProvider,
      hasUsers: userCount > 0,
      capabilities,
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Database connection check failed.' },
      { status: 500 }
    );
  }
}
