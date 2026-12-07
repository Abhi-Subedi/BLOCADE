import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import {
  DEFAULT_EDITOR_PREFS,
  DEFAULT_NOTIFICATION_PREFS,
} from '@/data/seed';
import { createAccountSchema } from '@/lib/validations';
import {
  buildSessionCookieHeader,
  createSession,
  hashPassword,
  hashToken,
  isCsrfValid,
} from '@/lib/server/auth';
import {
  getDb,
  getUserCount,
  getWorkspaceSnapshot,
  seedWorkspaceData,
  slugifyText,
} from '@/lib/server/db';
import { dispatchTransactionalEmail, getLaunchCapabilities } from '@/lib/server/mailer';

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

  const parsed = createAccountSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid registration data.' },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const fullName = parsed.data.fullName.trim();
  const db = getDb();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existing) {
    return NextResponse.json(
      { error: 'An account with this email already exists.' },
      { status: 409 }
    );
  }

  const isFirstAccount = getUserCount(db) === 0;
  const userId = `u-${crypto.randomUUID()}`;
  const workspaceId = `ws-${crypto.randomUUID().slice(0, 12)}`;
  const usernameBase = slugifyText(email.split('@')[0] || fullName).replace(/-/g, '.');
  const username = `${usernameBase || 'user'}.${userId.slice(-4)}`;
  const passwordHash = hashPassword(parsed.data.password);
  const nowIso = new Date().toISOString();

  const wsName = `${fullName.split(' ')[0]}'s Workspace`;
  const wsSlug = `${slugifyText(wsName)}-${workspaceId.slice(-4)}`;

  db.prepare(
    'INSERT INTO users (id, name, username, email, password_hash, bio, plan_label, email_verified, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    userId,
    fullName,
    username,
    email,
    passwordHash,
    'Structured notes, research guides, and collaborative workspace.',
    isFirstAccount ? 'Pro Workspace' : 'Free Workspace',
    0,
    nowIso
  );

  db.prepare(`
    INSERT INTO workspaces (
      id, owner_id, name, slug, description, plan, billing_cycle,
      theme, density, sidebar_layout, accent_label,
      editor_prefs_json, notification_prefs_json, integrations_json,
      recent_searches_json, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    workspaceId,
    userId,
    wsName,
    wsSlug,
    'Personal & team knowledge workspace for structured notes, docs, and projects.',
    isFirstAccount ? 'Pro' : 'Free',
    'monthly',
    'light',
    'comfortable',
    'remember',
    'Indigo',
    JSON.stringify(DEFAULT_EDITOR_PREFS),
    JSON.stringify(DEFAULT_NOTIFICATION_PREFS),
    JSON.stringify({
      googleDrive: false,
      github: false,
      slack: false,
      notionImport: false,
    }),
    JSON.stringify(['Electromagnetism', 'JavaScript']),
    nowIso,
    nowIso
  );

  seedWorkspaceData(db, workspaceId, fullName, email);

  // Create verification token
  const rawVerifyToken = crypto.randomBytes(24).toString('hex');
  db.prepare(
    'INSERT INTO auth_tokens (id, user_id, token_hash, kind, expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(
    `tok-${crypto.randomUUID()}`,
    userId,
    hashToken(rawVerifyToken),
    'verify_email',
    Date.now() + 1000 * 60 * 60 * 24,
    Date.now()
  );

  const mailResult = await dispatchTransactionalEmail({
    to: email,
    subject: 'Verify your Blocera account',
    text: `Your Blocera email verification code is: ${rawVerifyToken}`,
    previewToken: rawVerifyToken,
  });

  const { signedToken } = createSession(db, userId);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
  const snapshot = getWorkspaceSnapshot(db, workspaceId, userRow);

  const res = NextResponse.json(
    {
      authenticated: true,
      sessionToken: signedToken,
      verificationDelivery: mailResult,
      capabilities: getLaunchCapabilities(),
      snapshot,
    },
    { status: 201 }
  );
  res.headers.append('Set-Cookie', buildSessionCookieHeader(signedToken));
  return res;
}
