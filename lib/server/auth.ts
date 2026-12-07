import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';

export const SESSION_COOKIE_NAME = 'blocera_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

declare global {
  var __bloceraEphemeralSecret: Buffer | undefined;
}

function getSessionSecret(): Buffer {
  const configured = process.env.AUTH_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  if (!globalThis.__bloceraEphemeralSecret) {
    globalThis.__bloceraEphemeralSecret = crypto.randomBytes(32);
  }
  return globalThis.__bloceraEphemeralSecret;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function hashToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function signSessionId(sessionId: string): string {
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sessionId)
    .digest('base64url');
  return `${sessionId}.${sig}`;
}

function verifySignedSessionToken(token: string): string | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!sessionId || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(sessionId)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }
  return sessionId;
}

export function createSession(
  db: DatabaseSync,
  userId: string
): { signedToken: string; sessionId: string; expiresAt: number } {
  const sessionId = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const expiresAt = now + SESSION_TTL_MS;

  db.prepare(
    'INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(sessionId, userId, expiresAt, now);

  return {
    signedToken: signSessionId(sessionId),
    sessionId,
    expiresAt,
  };
}

export function buildSessionCookieHeader(signedToken: string, maxAgeSeconds = 60 * 60 * 24 * 14): string {
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(signedToken)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export function buildClearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`;
}

export interface AuthContext {
  db: DatabaseSync;
  sessionId: string;
  userId: string;
  workspaceId: string;
  userRow: Record<string, unknown>;
}

function extractRawToken(req: NextRequest): { token: string | null; viaCookie: boolean } {
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return { token: bearer, viaCookie: false };
  }

  const cookieVal = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (cookieVal) {
    return { token: decodeURIComponent(cookieVal), viaCookie: true };
  }

  return { token: null, viaCookie: false };
}

export function isCsrfValid(req: NextRequest): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') {
    return true;
  }

  // Bearer token requests are immune to browser ambient cookie CSRF
  const authHeader = req.headers.get('authorization');
  if (authHeader && authHeader.toLowerCase().startsWith('bearer ')) {
    return true;
  }

  // Custom header check (cannot be sent cross-origin without explicit CORS preflight)
  if (req.headers.get('x-requested-with') === 'XMLHttpRequest') {
    return true;
  }

  // Origin / Host match check
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) return true;
    } catch {
      return false;
    }
  }

  return false;
}

export function getAuthContext(req: NextRequest, customDb?: DatabaseSync): AuthContext | null {
  const db = customDb ?? getDb();
  const { token } = extractRawToken(req);
  if (!token) return null;

  const sessionId = verifySignedSessionToken(token);
  if (!sessionId) return null;

  const sessionRow = db
    .prepare('SELECT id, user_id, expires_at FROM sessions WHERE id = ?')
    .get(sessionId);

  if (!sessionRow) return null;
  if (Number(sessionRow.expires_at) < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(sessionId);
    return null;
  }

  const userRow = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(String(sessionRow.user_id));

  if (!userRow) return null;

  const workspaceRow = db
    .prepare('SELECT id FROM workspaces WHERE owner_id = ? ORDER BY created_at ASC LIMIT 1')
    .get(String(userRow.id));

  if (!workspaceRow) return null;

  return {
    db,
    sessionId,
    userId: String(userRow.id),
    workspaceId: String(workspaceRow.id),
    userRow,
  };
}

export function requireAuth(
  req: NextRequest,
  customDb?: DatabaseSync
): { ok: true; ctx: AuthContext } | { ok: false; response: NextResponse } {
  const { viaCookie } = extractRawToken(req);
  if (viaCookie && !isCsrfValid(req)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Cross-site request validation failed.' },
        { status: 403 }
      ),
    };
  }

  const ctx = getAuthContext(req, customDb);
  if (!ctx) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Authentication required. Please sign in to save workspace changes.' },
        { status: 401 }
      ),
    };
  }

  return { ok: true, ctx };
}
