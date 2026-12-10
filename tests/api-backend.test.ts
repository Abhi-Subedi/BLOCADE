import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'bun:test';
import { NextRequest } from 'next/server';
import { hashPassword, verifyPassword } from '@/lib/server/auth';
import { sanitizeTipTapContent, ensureSupabaseUserWorkspace, getDb } from '@/lib/server/db';
import { GET as healthGet } from '@/app/api/health/route';
import { POST as registerPost } from '@/app/api/auth/register/route';
import { POST as loginPost } from '@/app/api/auth/login/route';
import { GET as meGet } from '@/app/api/auth/me/route';
import { POST as logoutPost } from '@/app/api/auth/logout/route';
import { POST as forgotPost } from '@/app/api/auth/forgot-password/route';
import { POST as resetPost } from '@/app/api/auth/reset-password/route';
import { POST as verifyEmailPost } from '@/app/api/auth/verify-email/route';
import { POST as changePwdPost } from '@/app/api/auth/change-password/route';
import { POST as deleteAccountPost } from '@/app/api/auth/delete-account/route';
import { POST as supabaseSessionPost } from '@/app/api/auth/supabase-session/route';
import { POST as createNotebookPost } from '@/app/api/notebooks/route';
import { POST as createFolderPost } from '@/app/api/folders/route';
import { GET as pagesGet, POST as pagesPost } from '@/app/api/pages/route';
import { GET as pageGet, PATCH as pagePatch, DELETE as pageDelete } from '@/app/api/pages/[id]/route';
import { PATCH as workspacePatch } from '@/app/api/workspace/route';
import { POST as sharingPost } from '@/app/api/sharing/route';
import { POST as billingPost } from '@/app/api/billing/route';

const testDbDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blocera-test-'));
const testDbPath = path.join(testDbDir, 'blocera-test.sqlite');
process.env.DATABASE_PATH = testDbPath;
process.env.AUTH_PROVIDER = 'local';
process.env.ALLOW_DEV_TOKEN_PREVIEW = '1';

afterAll(() => {
  try {
    globalThis.__bloceraDb?.close();
    globalThis.__bloceraDb = undefined;
  } catch {
    // ignore close error
  }
  fs.rmSync(testDbDir, { recursive: true, force: true });
});

function makeJsonReq(
  url: string,
  method: string,
  body?: unknown,
  token?: string,
  extraHeaders?: Record<string, string>
): NextRequest {
  const headers: Record<string, string> = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extraHeaders,
  };
  return new NextRequest(url, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

describe('Server Auth, Security & SQLite Backend API', () => {
  test('hashes passwords with scrypt salts and verifies timing-safely', () => {
    const hashA = hashPassword('MySecretPass1');
    const hashB = hashPassword('MySecretPass1');
    expect(hashA).not.toBe(hashB);
    expect(verifyPassword('MySecretPass1', hashA)).toBe(true);
    expect(verifyPassword('WrongPass1', hashA)).toBe(false);
  });

  test('sanitizes unsafe URLs inside TipTap JSON documents on server', () => {
    const cleaned = sanitizeTipTapContent({
      type: 'doc',
      content: [
        {
          type: 'paragraph',
          content: [
            {
              type: 'text',
              text: 'click',
              marks: [{ type: 'link', attrs: { href: 'javascript:alert(1)' } }],
            },
          ],
        },
        {
          type: 'image',
          attrs: { src: 'data:text/html,<script>alert(1)</script>' },
        },
      ],
    });

    const linkHref = cleaned.content?.[0]?.content?.[0]?.marks?.[0]?.attrs?.href;
    const imgSrc = cleaned.content?.[1]?.attrs?.src;
    expect(linkHref).toBe('https://blocera.app');
    expect(imgSrc).toBe('/images/electromagnetism-diagram.jpg');
  });

  test('enforces 401 authentication on protected API routes', async () => {
    const unauthPageRes = await pagesPost(
      makeJsonReq('http://localhost:3000/api/pages', 'POST', {
        title: 'Unauthorized Test',
        notebookId: 'nb-university',
        folderId: null,
        pageType: 'Notes',
      })
    );
    expect(unauthPageRes.status).toBe(401);

    const unauthWsRes = await workspacePatch(
      makeJsonReq('http://localhost:3000/api/workspace', 'PATCH', {
        theme: 'dark',
      })
    );
    expect(unauthWsRes.status).toBe(401);

    const unauthBillingRes = await billingPost(
      makeJsonReq('http://localhost:3000/api/billing', 'POST', {
        action: 'select-plan',
        plan: 'Team',
      })
    );
    expect(unauthBillingRes.status).toBe(401);
  });

  test('rejects cookie-authenticated mutations missing CSRF origin/header checks', async () => {
    const csrfReq = new NextRequest('http://localhost:3000/api/workspace', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Host: 'localhost:3000',
        Origin: 'https://evil-site.example',
        Cookie: 'blocera_session=fake.sig',
      },
      body: JSON.stringify({ theme: 'dark' }),
    });
    const res = await workspacePatch(csrfReq);
    expect(res.status).toBe(403);
  });

  test('full end-to-end backend lifecycle: register -> verify -> CRUD -> share -> billing -> reset password -> delete', async () => {
    const healthRes = await healthGet();
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as {
      ok: boolean;
      timestamp: string;
      hasUsers?: unknown;
    };
    expect(healthJson.ok).toBe(true);
    expect(typeof healthJson.timestamp).toBe('string');
    expect(healthJson.hasUsers).toBeUndefined();

    // 1. Register first account
    const regRes = await registerPost(
      makeJsonReq('http://localhost:3000/api/auth/register', 'POST', {
        fullName: 'Abhinandan Tester',
        email: 'abhi.qa@blocera.app',
        password: 'Password123',
        confirmPassword: 'Password123',
        acceptTerms: true,
      })
    );
    expect(regRes.status).toBe(201);
    const regData = (await regRes.json()) as {
      authenticated: boolean;
      sessionToken: string;
      verificationDelivery: { previewToken?: string };
      snapshot: { user: { email: string }; pages: { id: string }[] };
    };
    expect(regData.authenticated).toBe(true);
    expect(regData.sessionToken.length).toBeGreaterThan(20);
    const token = regData.sessionToken;

    // 2. Verify email token
    const verifyRes = await verifyEmailPost(
      makeJsonReq(
        'http://localhost:3000/api/auth/verify-email',
        'POST',
        { action: 'verify', token: regData.verificationDelivery.previewToken },
        token
      )
    );
    expect(verifyRes.status).toBe(200);

    // 3. Check /api/auth/me reflects verified user
    const meRes = await meGet(
      makeJsonReq('http://localhost:3000/api/auth/me', 'GET', undefined, token)
    );
    const meData = (await meRes.json()) as {
      authenticated: boolean;
      snapshot: { user: { emailVerified: boolean } };
    };
    expect(meData.authenticated).toBe(true);
    expect(meData.snapshot.user.emailVerified).toBe(true);

    // 4. Create notebook, folder, and page, then edit and delete page
    const nbRes = await createNotebookPost(
      makeJsonReq(
        'http://localhost:3000/api/notebooks',
        'POST',
        { id: 'nb-qa-1', name: 'QA Engineering', icon: 'code-2' },
        token
      )
    );
    expect(nbRes.status).toBe(201);

    const folderRes = await createFolderPost(
      makeJsonReq(
        'http://localhost:3000/api/folders',
        'POST',
        { id: 'f-qa-1', name: 'Integration Specs', notebookId: 'nb-qa-1' },
        token
      )
    );
    expect(folderRes.status).toBe(201);

    const pageRes = await pagesPost(
      makeJsonReq(
        'http://localhost:3000/api/pages',
        'POST',
        {
          id: 'p-qa-1',
          action: 'create',
          title: 'Backend Verification Spec',
          notebookId: 'nb-qa-1',
          folderId: 'f-qa-1',
          pageType: 'Reference',
        },
        token
      )
    );
    expect(pageRes.status).toBe(201);

    const listPagesRes = await pagesGet(
      makeJsonReq('http://localhost:3000/api/pages?limit=10&offset=0', 'GET', undefined, token)
    );
    expect(listPagesRes.status).toBe(200);
    const listPagesJson = (await listPagesRes.json()) as {
      pages: { id: string }[];
      pagination: { total: number };
    };
    expect(listPagesJson.pages.some((p) => p.id === 'p-qa-1')).toBe(true);
    expect(listPagesJson.pagination.total).toBeGreaterThan(0);

    const singlePageRes = await pageGet(
      makeJsonReq('http://localhost:3000/api/pages/p-qa-1', 'GET', undefined, token),
      { params: Promise.resolve({ id: 'p-qa-1' }) }
    );
    expect(singlePageRes.status).toBe(200);

    const patchRes = await pagePatch(
      makeJsonReq(
        'http://localhost:3000/api/pages/p-qa-1',
        'PATCH',
        {
          title: 'Backend Verification Spec v2',
          toggleFavorite: false,
          content: {
            type: 'doc',
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Verified SQLite persistence.' }] }],
          },
        },
        token
      ),
      { params: Promise.resolve({ id: 'p-qa-1' }) }
    );
    expect(patchRes.status).toBe(200);

    // 5. Collaborator invite + Billing plan update + card tokenization (no raw PAN stored)
    const shareRes = await sharingPost(
      makeJsonReq(
        'http://localhost:3000/api/sharing',
        'POST',
        {
          action: 'invite',
          email: 'reviewer@blocera.app',
          target: 'Backend Verification Spec v2',
          permission: 'Editor',
        },
        token
      )
    );
    expect(shareRes.status).toBe(201);

    const cardRes = await billingPost(
      makeJsonReq(
        'http://localhost:3000/api/billing',
        'POST',
        {
          action: 'add-card',
          cardholder: 'Abhinandan Tester',
          cardNumber: '4242 4242 4242 4242',
          expiry: '08/29',
          cvc: '123',
        },
        token
      )
    );
    expect(cardRes.status).toBe(410);

    const demoCheckoutRes = await billingPost(
      makeJsonReq(
        'http://localhost:3000/api/billing',
        'POST',
        {
          action: 'demo-checkout',
          plan: 'Team',
          billingCycle: 'yearly',
        },
        token
      )
    );
    expect(demoCheckoutRes.status).toBe(201);
    const demoCheckoutJson = (await demoCheckoutRes.json()) as {
      mode: string;
      plan: string;
      invoice: { id: string; status: string; amount: string };
    };
    expect(demoCheckoutJson.mode).toBe('demo-checkout');
    expect(demoCheckoutJson.plan).toBe('Team');
    expect(demoCheckoutJson.invoice.id.startsWith('INV-DEMO-')).toBe(true);
    expect(demoCheckoutJson.invoice.status).toBe('Paid');
    expect(demoCheckoutJson.invoice.amount).toBe('$288.00');

    // 6. Change password & verify login with new password
    const pwdChangeRes = await changePwdPost(
      makeJsonReq(
        'http://localhost:3000/api/auth/change-password',
        'POST',
        { currentPassword: 'Password123', newPassword: 'NewPassword456' },
        token
      )
    );
    expect(pwdChangeRes.status).toBe(200);

    const logoutRes = await logoutPost(
      makeJsonReq('http://localhost:3000/api/auth/logout', 'POST', undefined, token)
    );
    expect(logoutRes.status).toBe(200);

    // Old token must now be invalid
    const postLogoutMe = await meGet(
      makeJsonReq('http://localhost:3000/api/auth/me', 'GET', undefined, token)
    );
    const postLogoutJson = (await postLogoutMe.json()) as { authenticated: boolean };
    expect(postLogoutJson.authenticated).toBe(false);

    // Login with new password
    const loginRes = await loginPost(
      makeJsonReq('http://localhost:3000/api/auth/login', 'POST', {
        email: 'abhi.qa@blocera.app',
        password: 'NewPassword456',
      })
    );
    expect(loginRes.status).toBe(200);
    const loginJson = (await loginRes.json()) as {
      sessionToken: string;
      snapshot: { pages: { id: string; title: string }[] };
    };
    expect(
      loginJson.snapshot.pages.some(
        (p) => p.id === 'p-qa-1' && p.title === 'Backend Verification Spec v2'
      )
    ).toBe(true);

    // 7. Forgot & reset password flow
    const forgotRes = await forgotPost(
      makeJsonReq('http://localhost:3000/api/auth/forgot-password', 'POST', {
        email: 'abhi.qa@blocera.app',
      })
    );
    expect(forgotRes.status).toBe(200);
    const forgotJson = (await forgotRes.json()) as {
      delivery: { previewToken?: string };
    };
    expect(forgotJson.delivery.previewToken).toBeDefined();

    const resetRes = await resetPost(
      makeJsonReq('http://localhost:3000/api/auth/reset-password', 'POST', {
        token: forgotJson.delivery.previewToken,
        password: 'FinalPassword789',
        confirmPassword: 'FinalPassword789',
      })
    );
    expect(resetRes.status).toBe(200);

    const finalLogin = await loginPost(
      makeJsonReq('http://localhost:3000/api/auth/login', 'POST', {
        email: 'abhi.qa@blocera.app',
        password: 'FinalPassword789',
      })
    );
    expect(finalLogin.status).toBe(200);
    const finalJson = (await finalLogin.json()) as { sessionToken: string };

    // 8. Delete page and delete account cleanly
    const delPageRes = await pageDelete(
      makeJsonReq('http://localhost:3000/api/pages/p-qa-1', 'DELETE', undefined, finalJson.sessionToken),
      { params: Promise.resolve({ id: 'p-qa-1' }) }
    );
    expect(delPageRes.status).toBe(200);

    const delAcctRes = await deleteAccountPost(
      makeJsonReq(
        'http://localhost:3000/api/auth/delete-account',
        'POST',
        { confirmation: 'DELETE' },
        finalJson.sessionToken
      )
    );
    expect(delAcctRes.status).toBe(200);
  });

  test('gates Supabase session route in local mode and provisions Supabase-linked workspaces cleanly', async () => {
    const localExchange = await supabaseSessionPost(
      makeJsonReq('http://localhost:3000/api/auth/supabase-session', 'POST', {
        accessToken: 'invalid.jwt.token-value-123',
      })
    );
    expect(localExchange.status).toBe(404);

    const db = getDb();
    const first = ensureSupabaseUserWorkspace(db, {
      id: 'supa-uid-001',
      email: 'supa.member@blocera.app',
      name: 'Supa Member',
      emailVerified: true,
    });
    expect(first.isNewAccount).toBe(true);
    expect(String(first.userRow.auth_provider)).toBe('supabase');

    const second = ensureSupabaseUserWorkspace(db, {
      id: 'supa-uid-001',
      email: 'supa.member@blocera.app',
      name: 'Supa Member',
      emailVerified: true,
    });
    expect(second.isNewAccount).toBe(false);
    expect(second.workspaceId).toBe(first.workspaceId);
  });
});
