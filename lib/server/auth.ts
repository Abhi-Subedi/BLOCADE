import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';
import { assertServerConfig, isProduction } from '@/lib/server/env';

export const SESSION_COOKIE_NAME = 'blocera_session';
export const SESSION_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 days
const SESSION_TTL_MS = SESSION_COOKIE_MAX_AGE_SECONDS * 1000;
const MIN_AUTH_SECRET_LENGTH = 32;

// Cookie attributes used by the session cookie. `Secure` is only added in
// production so local HTTP development and tests keep working (SEC-008).
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  secure: isProduction(),
} as const;

declare global {
  var __bloceraEphemeralSecret: Buffer | undefined;
  var __bloceraLastAuthPruneAt: number | undefined;
}

const AUTH_PRUNE_INTERVAL_MS = 5 * 60 * 1000;

function getPreviousSessionSecret(): Buffer | null {
  const configured = process.env.AUTH_SECRET_PREVIOUS?.trim();
  if (!configured) return null;
  if (isProduction() && configured.length < MIN_AUTH_SECRET_LENGTH) {
    return null;
  }
  return crypto.createHash('sha256').update(configured).digest();
}

function getSessionSecret(): Buffer {
  // Lazy production configuration check (never at module top level).
  assertServerConfig();

  const configured = process.env.AUTH_SECRET?.trim();
  if (configured) {
    if (isProduction() && configured.length < MIN_AUTH_SECRET_LENGTH) {
      throw new Error(
        `AUTH_SECRET must be at least ${MIN_AUTH_SECRET_LENGTH} characters in production.`
      );
    }
    return crypto.createHash('sha256').update(configured).digest();
  }

  if (isProduction()) {
    throw new Error(
      'AUTH_SECRET is required in production to create or verify sessions.'
    );
  }

  // Development/test only: keep an ephemeral secret so sessions work locally
  // even when AUTH_SECRET is unset.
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

function verifySignatureWithSecret(sessionId: string, sig: string, secret: Buffer): boolean {
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(sessionId)
    .digest('base64url');

  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function verifySignedSessionToken(token: string): string | null {
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!sessionId || !sig) return null;

  if (verifySignatureWithSecret(sessionId, sig, getSessionSecret())) {
    return sessionId;
  }

  const previous = getPreviousSessionSecret();
  if (previous && verifySignatureWithSecret(sessionId, sig, previous)) {
    return sessionId;
  }

  return null;
}

export function pruneExpiredAuthRecords(db: DatabaseSync, force = false): void {
  const now = Date.now();
  const lastPrune = globalThis.__bloceraLastAuthPruneAt ?? 0;
  if (!force && now - lastPrune < AUTH_PRUNE_INTERVAL_MS) return;
  globalThis.__bloceraLastAuthPruneAt = now;

  try {
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now);
    db.prepare('DELETE FROM auth_tokens WHERE expires_at < ? OR used_at IS NOT NULL').run(now);
  } catch {
    // Best-effort cleanup; never break session issuance.
  }
}

export function createSession(
  db: DatabaseSync,
  userId: string
): { signedToken: string; sessionId: string; expiresAt: number } {
  pruneExpiredAuthRecords(db);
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

export function buildSessionCookieHeader(
  signedToken: string,
  maxAgeSeconds = SESSION_COOKIE_MAX_AGE_SECONDS
): string {
  return serializeSessionCookie(signedToken, maxAgeSeconds);
}

export function buildClearSessionCookieHeader(): string {
  return serializeSessionCookie('', 0);
}

function serializeSessionCookie(value: string, maxAgeSeconds: number): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(value)}`,
    `Path=${SESSION_COOKIE_OPTIONS.path}`,
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (SESSION_COOKIE_OPTIONS.secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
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
    try {
      return { token: decodeURIComponent(cookieVal), viaCookie: true };
    } catch {
      // Malformed percent-encoding must never turn protected routes into 500s.
      return { token: null, viaCookie: true };
    }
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

  // Origin is authoritative when present: a cross-origin Origin always fails,
  // even if a custom header was (incorrectly) attached.
  const origin = req.headers.get('origin');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (origin) {
    if (!host) return false;
    try {
      if (new URL(origin).host !== host) return false;
    } catch {
      return false;
    }
    return true;
  }

  // Custom header check (cannot be sent cross-origin without explicit CORS preflight)
  if (req.headers.get('x-requested-with') === 'XMLHttpRequest') {
    return true;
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
