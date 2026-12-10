import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { NextRequest } from 'next/server';
import { createSession, getAuthContext, hashPassword } from '@/lib/server/auth';
import {
  IdentityConflictError,
  ensureSupabaseUserWorkspace,
  getDb,
  seedWorkspaceData,
  withTransaction,
} from '@/lib/server/db';
import { assertServerConfig } from '@/lib/server/env';
import { verifyStripeSignature } from '@/lib/server/stripe';
import { isSupabaseConfigured } from '@/lib/supabase/config';
import { POST as registerPost } from '@/app/api/auth/register/route';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as meGet } from '@/app/api/auth/me/route';
import { POST as forgotPost } from '@/app/api/auth/forgot-password/route';
import { POST as resetPost } from '@/app/api/auth/reset-password/route';
import { POST as verifyEmailPost } from '@/app/api/auth/verify-email/route';
import { POST as changePwdPost } from '@/app/api/auth/change-password/route';
import { POST as deleteAccountPost } from '@/app/api/auth/delete-account/route';
import { POST as supabaseSessionPost } from '@/app/api/auth/supabase-session/route';
import { POST as billingPost } from '@/app/api/billing/route';
import { POST as webhookPost } from '@/app/api/billing/webhook/route';
import { POST as pagesPost } from '@/app/api/pages/route';
import { POST as workspacePost } from '@/app/api/workspace/route';
import { GET as sharedLinkGet } from '@/app/api/shared-link/[token]/route';

const testDbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blocera-sec-test-'));
const testDbPath = path.join(testDbDir, 'blocera-sec.sqlite');
process.env.DATABASE_PATH = testDbPath;

const SAVED_ENV: Record<string, string | undefined> = {};
const ENV_KEYS = [
  'NODE_ENV',
  'AUTH_PROVIDER',
  'AUTH_SECRET',
  'AUTH_SECRET_PREVIOUS',
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PRICE_PRO_MONTH',
  'DEMO_MODE',
  'DEMO_BILLING_MODE',
  'ALLOW_DEV_TOKEN_PREVIEW',
];

function snapshotEnv(): void {
  for (const k of ENV_KEYS) {
    SAVED_ENV[k] = process.env[k];
  }
}

function restoreEnv(): void {
  for (const k of ENV_KEYS) {
    if (SAVED_ENV[k] === undefined) {
      delete process.env[k];
    } else {
      process.env[k] = SAVED_ENV[k];
    }
  }
}

function setEnv(key: string, value: string | undefined): void {
  const env = process.env as Record<string, string | undefined>;
  if (value === undefined) {
    delete env[key];
  } else {
    env[key] = value;
  }
}

function makeReq(
  url: string,
  method: string,
  body?: unknown,
  headers: Record<string, string> = {}
): NextRequest {
  const reqHeaders: Record<string, string> = {
    Host: 'localhost:3000',
    'X-Requested-With': 'XMLHttpRequest',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...headers,
  };
  return new NextRequest(url, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function signStripePayload(payload: string, secret: string, timestampSeconds: number): string {
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${timestampSeconds}.${payload}`)
    .digest('hex');
  return `t=${timestampSeconds},v1=${sig}`;
}

snapshotEnv();

beforeEach(() => {
  restoreEnv();
  setEnv('DATABASE_PATH', testDbPath);
  setEnv('AUTH_PROVIDER', 'local');
  setEnv('AUTH_SECRET', 'a'.repeat(48));
});

afterEach(() => {
  restoreEnv();
});

afterAll(() => {
  restoreEnv();
  try {
    globalThis.__bloceraDb?.close();
    globalThis.__bloceraDb = undefined;
  } catch {
    // ignore
  }
  fs.rmSync(testDbDir, { recursive: true, force: true });
});

describe('Security & Production Readiness Regressions', () => {
  test('SEC-005/SEC-006: production config validation fails fast on missing secret or Supabase env', () => {
    setEnv('NODE_ENV', 'production');
    setEnv('AUTH_SECRET', 'short');
    expect(() => assertServerConfig()).toThrow();

    setEnv('AUTH_SECRET', 'b'.repeat(48));
    setEnv('AUTH_SECRET_PREVIOUS', 'too-short');
    expect(() => assertServerConfig()).toThrow();

    setEnv('AUTH_SECRET_PREVIOUS', undefined);
    setEnv('AUTH_PROVIDER', 'supabase');
    setEnv('NEXT_PUBLIC_SUPABASE_URL', undefined);
    setEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', undefined);
    expect(isSupabaseConfigured()).toBe(false);
    expect(() => assertServerConfig()).toThrow();

    setEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    setEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test_key');
    expect(isSupabaseConfigured()).toBe(true);
    expect(() => assertServerConfig()).not.toThrow();
  });

  test('SEC-005 rotation: accepts session tokens signed with AUTH_SECRET_PREVIOUS', () => {
    setEnv('AUTH_SECRET', 'old-secret-value-at-least-32-chars-long');
    const db = getDb();
    const userId = `u-rot-${crypto.randomUUID()}`;
    const wsId = `ws-rot-${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    db.prepare(
      'INSERT INTO users (id, name, username, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(userId, 'Rotation User', 'rot.user', 'rot@blocera.app', hashPassword('Pass1234'), now);
    db.prepare(
      `INSERT INTO workspaces (id, owner_id, name, slug, editor_prefs_json, notification_prefs_json, integrations_json, recent_searches_json, created_at, updated_at)
       VALUES (?, ?, 'Rot WS', 'rot-ws', '{}', '{}', '{}', '[]', ?, ?)`
    ).run(wsId, userId, now, now);

    const { signedToken } = createSession(db, userId);

    // Rotate secret
    setEnv('AUTH_SECRET_PREVIOUS', 'old-secret-value-at-least-32-chars-long');
    setEnv('AUTH_SECRET', 'new-secret-value-at-least-32-chars-long');

    const req = makeReq('http://localhost:3000/api/auth/me', 'GET', undefined, {
      Authorization: `Bearer ${signedToken}`,
    });
    const ctx = getAuthContext(req, db);
    expect(ctx).not.toBeNull();
    expect(ctx?.userId).toBe(userId);
  });

  test('SEC-002: AUTH_PROVIDER=supabase disables all local auth routes with 404', async () => {
    setEnv('AUTH_PROVIDER', 'supabase');
    setEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    setEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test_key');

    const endpoints = [
      registerPost(makeReq('http://localhost:3000/api/auth/register', 'POST', {})),
      loginPost(makeReq('http://localhost:3000/api/auth/login', 'POST', {})),
      forgotPost(makeReq('http://localhost:3000/api/auth/forgot-password', 'POST', {})),
      resetPost(makeReq('http://localhost:3000/api/auth/reset-password', 'POST', {})),
      verifyEmailPost(makeReq('http://localhost:3000/api/auth/verify-email', 'POST', {})),
      changePwdPost(makeReq('http://localhost:3000/api/auth/change-password', 'POST', {})),
    ];

    const responses = await Promise.all(endpoints);
    for (const res of responses) {
      expect(res.status).toBe(404);
    }
  });

  test('SEC-004: cross-origin supabase-session exchange returns 403', async () => {
    setEnv('AUTH_PROVIDER', 'supabase');
    setEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://example.supabase.co');
    setEnv('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test_key');

    const res = await supabaseSessionPost(
      new NextRequest('http://localhost:3000/api/auth/supabase-session', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Host: 'localhost:3000',
          Origin: 'https://evil.example',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({ accessToken: 'aaa.bbb.ccc' }),
      })
    );
    expect(res.status).toBe(403);
  });

  test('SEC-001 & SEC-009: production hides forgot-password tokens and sessionToken in JSON', async () => {
    setEnv('NODE_ENV', 'production');
    setEnv('ALLOW_DEV_TOKEN_PREVIEW', '1'); // must be ignored in production

    const regRes = await registerPost(
      makeReq('http://localhost:3000/api/auth/register', 'POST', {
        fullName: 'Prod User',
        email: 'prod.user@blocera.app',
        password: 'Password123',
        confirmPassword: 'Password123',
        acceptTerms: true,
      })
    );
    expect(regRes.status).toBe(201);
    const regJson = (await regRes.json()) as Record<string, unknown>;
    expect(regJson.sessionToken).toBeUndefined();

    const forgotExisting = await forgotPost(
      makeReq('http://localhost:3000/api/auth/forgot-password', 'POST', {
        email: 'prod.user@blocera.app',
      })
    );
    const forgotMissing = await forgotPost(
      makeReq('http://localhost:3000/api/auth/forgot-password', 'POST', {
        email: 'nobody@blocera.app',
      })
    );
    expect(forgotExisting.status).toBe(200);
    expect(forgotMissing.status).toBe(200);
    const existingBody = (await forgotExisting.json()) as Record<string, unknown>;
    const missingBody = (await forgotMissing.json()) as Record<string, unknown>;
    expect(existingBody).toEqual(missingBody);
    expect(existingBody.delivery).toBeUndefined();
  });

  test('SEC-003 & SEC-010: unverified email refuses auto-link and Supabase delete fails closed without service key', async () => {
    const db = getDb();
    const now = new Date().toISOString();
    const localUserId = `u-unv-${crypto.randomUUID()}`;
    db.prepare(
      'INSERT INTO users (id, name, username, email, password_hash, email_verified, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)'
    ).run(localUserId, 'Unverified Local', 'unv.local', 'conflict@blocera.app', hashPassword('Pass1234'), now);

    expect(() =>
      ensureSupabaseUserWorkspace(db, {
        id: 'supa-conflict-uid',
        email: 'conflict@blocera.app',
        name: 'Conflict User',
        emailVerified: true,
      })
    ).toThrow(IdentityConflictError);

    // Supabase user deletion in production without SUPABASE_SERVICE_ROLE_KEY returns 500 and keeps local row.
    const supa = ensureSupabaseUserWorkspace(db, {
      id: 'supa-del-uid',
      email: 'supadel@blocera.app',
      name: 'Supa Del',
      emailVerified: true,
    });
    const { signedToken } = createSession(db, String(supa.userRow.id));

    setEnv('NODE_ENV', 'production');
    setEnv('SUPABASE_SERVICE_ROLE_KEY', undefined);

    const delRes = await deleteAccountPost(
      makeReq(
        'http://localhost:3000/api/auth/delete-account',
        'POST',
        { confirmation: 'DELETE' },
        { Authorization: `Bearer ${signedToken}` }
      )
    );
    expect(delRes.status).toBe(500);
    const stillExists = db
      .prepare('SELECT id FROM users WHERE id = ?')
      .get(String(supa.userRow.id));
    expect(stillExists).toBeDefined();
  });

  test('SEC-007 & SEC-008: malformed cookie returns 401 and login rate limiting returns 429', async () => {
    const malformedReq = new NextRequest('http://localhost:3000/api/pages', {
      method: 'POST',
      headers: {
        Host: 'localhost:3000',
        'X-Requested-With': 'XMLHttpRequest',
        'Content-Type': 'application/json',
        Cookie: 'blocera_session=%E0%A4%A',
      },
      body: JSON.stringify({ title: 'Bad Cookie' }),
    });
    const malformedRes = await pagesPost(malformedReq);
    expect(malformedRes.status).toBe(401);

    // Trigger rate limit on login for a single email + IP
    let lastStatus = 0;
    let retryAfter: string | null = null;
    for (let i = 0; i < 12; i += 1) {
      const res = await loginPost(
        makeReq(
          'http://localhost:3000/api/auth/login',
          'POST',
          { email: 'ratelimit@blocera.app', password: 'WrongPassword1' },
          { 'x-forwarded-for': '203.0.113.55' }
        )
      );
      lastStatus = res.status;
      retryAfter = res.headers.get('Retry-After');
      if (lastStatus === 429) break;
    }
    expect(lastStatus).toBe(429);
    expect(Number(retryAfter)).toBeGreaterThan(0);

    // Rate limit on public shared-link endpoint
    let shareStatus = 0;
    for (let i = 0; i < 65; i += 1) {
      const res = await sharedLinkGet(
        makeReq('http://localhost:3000/api/shared-link/nonexistenttoken123', 'GET', undefined, {
          'x-forwarded-for': '203.0.113.77',
        }),
        { params: Promise.resolve({ token: 'nonexistenttoken123' }) }
      );
      shareStatus = res.status;
      if (shareStatus === 429) break;
    }
    expect(shareStatus).toBe(429);
  });

  test('BILL-001/004/005: production disables demo checkout, verifies webhook signatures, replays idempotently, and downgrades on cancel', async () => {
    const db = getDb();
    const supa = ensureSupabaseUserWorkspace(db, {
      id: 'supa-bill-uid',
      email: 'bill.user@blocera.app',
      name: 'Bill User',
      emailVerified: true,
    });
    const { signedToken } = createSession(db, String(supa.userRow.id));

    setEnv('NODE_ENV', 'production');
    setEnv('DEMO_BILLING_MODE', undefined);
    setEnv('STRIPE_SECRET_KEY', undefined);

    const demoBlocked = await billingPost(
      makeReq(
        'http://localhost:3000/api/billing',
        'POST',
        { action: 'demo-checkout', plan: 'Team', billingCycle: 'yearly' },
        { Authorization: `Bearer ${signedToken}` }
      )
    );
    expect(demoBlocked.status).toBe(404);

    const paidBlocked = await billingPost(
      makeReq(
        'http://localhost:3000/api/billing',
        'POST',
        { action: 'select-plan', plan: 'Pro', billingCycle: 'monthly' },
        { Authorization: `Bearer ${signedToken}` }
      )
    );
    expect(paidBlocked.status).toBe(503);

    // Webhook signature tolerance check
    const whSecret = 'whsec_test_secret_12345';
    const nowSec = Math.floor(Date.now() / 1000);
    expect(
      verifyStripeSignature('{"id":"evt_1"}', signStripePayload('{"id":"evt_1"}', whSecret, nowSec - 600), whSecret, nowSec)
    ).toBe(false);

    setEnv('STRIPE_WEBHOOK_SECRET', whSecret);
    setEnv('STRIPE_SECRET_KEY', 'sk_test_123');

    const checkoutEvent = JSON.stringify({
      id: 'evt_checkout_001',
      type: 'checkout.session.completed',
      livemode: false,
      data: {
        object: {
          id: 'cs_test_001',
          created: nowSec,
          customer: 'cus_test_001',
          amount_total: 14400,
          metadata: { workspaceId: supa.workspaceId, plan: 'Pro' },
        },
      },
    });

    const whRes = await webhookPost(
      new NextRequest('http://localhost:3000/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripePayload(checkoutEvent, whSecret, nowSec),
        },
        body: checkoutEvent,
      })
    );
    expect(whRes.status).toBe(200);
    const wsAfterUpgrade = db
      .prepare('SELECT plan FROM workspaces WHERE id = ?')
      .get(supa.workspaceId) as { plan: string };
    expect(wsAfterUpgrade.plan).toBe('Pro');

    // Replay same event -> duplicate no-op
    const replayRes = await webhookPost(
      new NextRequest('http://localhost:3000/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripePayload(checkoutEvent, whSecret, nowSec),
        },
        body: checkoutEvent,
      })
    );
    expect(replayRes.status).toBe(200);
    const replayJson = (await replayRes.json()) as { duplicate?: boolean };
    expect(replayJson.duplicate).toBe(true);

    // Subscription deleted -> downgrade to Free
    const cancelEvent = JSON.stringify({
      id: 'evt_cancel_001',
      type: 'customer.subscription.deleted',
      livemode: false,
      data: {
        object: {
          id: 'sub_test_001',
          customer: 'cus_test_001',
        },
      },
    });
    const cancelRes = await webhookPost(
      new NextRequest('http://localhost:3000/api/billing/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': signStripePayload(cancelEvent, whSecret, nowSec),
        },
        body: cancelEvent,
      })
    );
    expect(cancelRes.status).toBe(200);
    const wsAfterCancel = db
      .prepare('SELECT plan FROM workspaces WHERE id = ?')
      .get(supa.workspaceId) as { plan: string };
    expect(wsAfterCancel.plan).toBe('Free');
  });

  test('DATA-001/002/004: transaction rollback, 413 payload limit, and clean production guest/workspace seeding', async () => {
    const db = getDb();
    const supa = ensureSupabaseUserWorkspace(db, {
      id: 'supa-data-uid',
      email: 'data.user@blocera.app',
      name: 'Data User',
      emailVerified: true,
    });
    const { signedToken } = createSession(db, String(supa.userRow.id));

    // Transaction rollback leaves zero partial rows
    expect(() =>
      withTransaction(db, () => {
        db.prepare(
          'INSERT INTO notebooks (id, workspace_id, slug, name, description, icon, created_at, owner, last_activity) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).run('nb-rollback-test', supa.workspaceId, 'rollback', 'Rollback', '', 'book-open', 'Today', 'Data User', 'Now');
        throw new Error('simulated failure');
      })
    ).toThrow('simulated failure');
    const rolledBack = db
      .prepare('SELECT id FROM notebooks WHERE id = ?')
      .get('nb-rollback-test');
    expect(rolledBack).toBeUndefined();

    // 413 payload limit on oversized page body (> 1 MiB)
    const hugeBody = JSON.stringify({
      title: 'Too Large',
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x'.repeat(1_100_000) }] }] },
    });
    const hugeRes = await pagesPost(
      new NextRequest('http://localhost:3000/api/pages', {
        method: 'POST',
        headers: {
          Host: 'localhost:3000',
          'X-Requested-With': 'XMLHttpRequest',
          'Content-Type': 'application/json',
          Authorization: `Bearer ${signedToken}`,
        },
        body: hugeBody,
      })
    );
    expect(hugeRes.status).toBe(413);

    // Production guest / reset-seed gating & clean non-demo seeding
    setEnv('NODE_ENV', 'production');
    setEnv('DEMO_MODE', undefined);

    const resetBlocked = await workspacePost(
      makeReq(
        'http://localhost:3000/api/workspace',
        'POST',
        { action: 'reset-seed' },
        { Authorization: `Bearer ${signedToken}` }
      )
    );
    expect(resetBlocked.status).toBe(404);

    const guestMeRes = await meGet(makeReq('http://localhost:3000/api/auth/me', 'GET'));
    expect(guestMeRes.status).toBe(200);
    const guestMe = (await guestMeRes.json()) as {
      authenticated: boolean;
      snapshot: { pages: unknown[]; user: { id: string } };
    };
    expect(guestMe.authenticated).toBe(false);
    expect(guestMe.snapshot.user.id).toBe('');
    expect(guestMe.snapshot.pages.length).toBe(0);

    // Clean production workspace seeding creates 1 starter notebook and 0 demo pages/invoices
    const cleanWsId = `ws-clean-${crypto.randomUUID()}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO workspaces (id, owner_id, name, slug, plan, editor_prefs_json, notification_prefs_json, integrations_json, recent_searches_json, created_at, updated_at)
       VALUES (?, ?, 'Clean WS', 'clean-ws', 'Free', '{}', '{}', '{}', '[]', ?, ?)`
    ).run(cleanWsId, String(supa.userRow.id), now, now);
    seedWorkspaceData(db, cleanWsId, 'Clean User', 'clean@blocera.app', { demo: false });

    const nbCount = db.prepare('SELECT COUNT(*) AS c FROM notebooks WHERE workspace_id = ?').get(cleanWsId) as { c: number };
    const pageCount = db.prepare('SELECT COUNT(*) AS c FROM pages WHERE workspace_id = ?').get(cleanWsId) as { c: number };
    const invCount = db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE workspace_id = ?').get(cleanWsId) as { c: number };
    expect(nbCount.c).toBe(1);
    expect(pageCount.c).toBe(0);
    expect(invCount.c).toBe(0);
  });
});
