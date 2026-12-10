# 02 — Audit: Authentication & Session Process

Scope: Supabase sign-up/sign-in, access-token exchange, local provisioning, session issuance, CSRF, email verification, password reset, and account lifecycle.

## End-to-end flow (as implemented)

```
Browser                         Next.js API                         Storage
-------                         -----------                         -------
signUp/signInWithPassword  ──▶  (Supabase hosted)
     │  access_token
     ▼
POST /api/auth/supabase-session ──▶ verifySupabaseAccessToken() ──▶ Supabase /auth/v1/user
     │                              ensureSupabaseUserWorkspace() ──▶ SQLite users/workspaces/seeds
     │                              createSession() ──▶ HMAC-signed id ──▶ SQLite sessions
     ◀── snapshot + sessionToken + Set-Cookie blocera_session
WorkspaceHydrator
  /api/auth/me (cookie)  ──▶ getAuthContext() ──▶ snapshot
  onAuthStateChange(TOKEN_REFRESHED) ──▶ POST /api/auth/supabase-session again
```

## Findings summary

| ID | Severity | Finding | Location |
|----|----------|---------|----------|
| SEC-001 | **P0** | Password-reset token returned to unauthenticated callers | `app/api/auth/forgot-password/route.ts:54-67`, `lib/server/mailer.ts:40-47` |
| SEC-002 | **P0** | Local and Supabase auth both active | `app/api/auth/login/route.ts`, `app/api/auth/register/route.ts` |
| SEC-003 | **P0** | Supabase identity merged into local account by unverified email | `lib/server/db.ts:674-686` |
| SEC-004 | **P0** | `/api/auth/supabase-session` has no CSRF/origin check (login CSRF) | `app/api/auth/supabase-session/route.ts:13-66` |
| SEC-005 | **P0** | Session secret is random per process when `AUTH_SECRET` unset | `lib/server/auth.ts:13-22` |
| SEC-006 | **P0** | Hardcoded Supabase project fallback; config cannot be disabled | `lib/supabase/config.ts:8-24`, `supabase/client-config.json` |
| SEC-007 | P1 | No rate limiting on any auth endpoint | all `app/api/auth/*` |
| SEC-008 | P1 | Hardcoded `SameSite=None; Partitioned`; malformed cookie can 500 | `lib/server/auth.ts:92-98,108-121` |
| SEC-009 | P1 | Signed session token returned in JSON and held in JS memory | register/login/supabase-session responses |
| SEC-010 | **P0** | Supabase account deletion/reset lifecycle incomplete | `app/api/auth/delete-account/route.ts:29-38`, `reset-password/route.ts:54-59` |
| SEC-011 | P1 | Email verification is not enforced anywhere | login/register/supabase-session |
| SEC-012 | P1 | Public `/api/health` exposes config state | `app/api/health/route.ts:5-25` |
| SEC-013 | P2 | Inconsistent password policy across schemas/routes | `lib/validations.ts:33-62` |

---

## SEC-001 — Password-reset token disclosure (P0)

**Evidence**
`forgot-password` issues a token for any existing email and calls `dispatchTransactionalEmail`. When `SMTP_URL` is unset (the default), the mailer returns `{ delivered: false, mode: 'preview', previewToken }`, and the route returns that object to the caller unchanged.

**Impact**
An unauthenticated attacker can:
1. Submit a victim email,
2. receive the raw reset token in the response,
3. call `/api/auth/reset-password`,
4. log in with the new password.

This applies to local accounts **and** Supabase-linked rows that have a local `auth_tokens` record. This is a full account-takeover chain. It also enables user enumeration (token present only for existing emails), contradicting the code comment.

**Fix**
- Never return `previewToken` unless `NODE_ENV !== 'production'` **and** an explicit `ALLOW_DEV_TOKEN_PREVIEW=1` is set.
- In production, always return the same generic response and HTTP status regardless of account existence.
- Do not issue local reset tokens at all when `AUTH_PROVIDER=supabase` (ADR-001); use Supabase recovery instead.
- Add a regression test asserting the response contains no token in production mode.

**Acceptance criteria**
- Production response for existing and non-existing emails is byte-identical in shape/status.
- No API response path returns `previewToken` when `NODE_ENV=production`.
- Test covers both account states.

---

## SEC-002 — Dual auth providers (P0)

**Evidence**
`isSupabaseConfigured()` is always true (SEC-006). `auth-experience.tsx` therefore always uses Supabase in the UI. But `POST /api/auth/register` and `POST /api/auth/login` are unconditional: they create and authenticate local password accounts with no email verification and no provider check.

**Impact**
- Anyone can bypass Supabase entirely via direct API calls.
- Creates unverified local identities that SEC-003 can then merge.
- Makes `change-password` (which blocks Supabase users) inconsistent with `reset-password` (which does not).
- First-account logic (`getUserCount(db) === 0`) can grant a Pro workspace to an API registrant on a fresh deployment.

**Fix**
Introduce `AUTH_PROVIDER` (`supabase | local`) and gate all local endpoints:
- In `supabase` mode: local register/login/forgot/reset/verify return `404` (preferred, to avoid advertising) or `403`.
- In `local` mode: `/api/auth/supabase-session` returns `404`.
- Refuse to boot if the mode is missing or contradictory in production.

**Acceptance criteria**
- Tests prove local endpoints are unreachable in Supabase mode and vice versa.
- No environment can enable both.

---

## SEC-003 — Email-based identity merge enables takeover (P0)

**Evidence**
`ensureSupabaseUserWorkspace` first looks up by `supabase_user_id`, then falls back to `WHERE LOWER(email) = LOWER(?)` and silently binds the Supabase UID to that local row (`lib/server/db.ts:674-686`).

**Impact**
Because local accounts can be created unverified (SEC-002), an attacker can:
1. create a local account with a victim's email,
2. have their Supabase identity link to it on first exchange,
3. inherit any existing local data or establish a pre-seeded identity.

Even without SEC-002, the local row's email was never verified, so email is not proof of ownership.

**Fix**
- Only link by email when **both** the Supabase user (`email_confirmed_at`) and the local row (`email_verified = 1`) are verified, and record an audit event.
- Otherwise create a separate identity keyed strictly by `supabase_user_id`; if the email collides, return a clear conflict error and require an explicit merge flow.
- Add a unique constraint/index strategy that does not rely on case-sensitive equality.

**Acceptance criteria**
- An unverified or mismatched identity never inherits an existing account.
- Conflict path returns a deterministic error and is tested.

---

## SEC-004 — Login CSRF / session fixation on the exchange (P0)

**Evidence**
`POST /api/auth/supabase-session` parses JSON and sets the session cookie without calling `isCsrfValid(req)`. It does not validate `Origin`, `Host`, or a custom header.

**Impact**
A cross-site request can set the victim's `blocera_session` cookie to an attacker-controlled account:
- A `Content-Type: text/plain` `fetch` is a CORS "simple request" and is sent without preflight.
- `NextRequest.json()` parses the body regardless of content type.
- The attacker cannot read the response, but the `Set-Cookie` is applied.

Result: the victim silently operates inside the attacker's account (planted content, later credential/social-engineering attacks) or loses their own session.

**Fix**
- Call `isCsrfValid(req)` first and return `403` on failure.
- Require an explicit `X-Requested-With` header or same-origin `Origin`.
- Prefer `SameSite=Lax` session cookies (same-site app) so cross-site POSTs never carry/accept the cookie.
- Add a regression test using a cross-origin `Origin` header.

**Acceptance criteria**
- Cross-origin exchange is rejected with `403`.
- Same-origin exchange succeeds.

---

## SEC-005 — Ephemeral session secret (P0)

**Evidence**
`getSessionSecret()` hashes `AUTH_SECRET` if present and ≥16 chars; otherwise it lazily creates a random 32-byte secret in a global. `AUTH_SECRET` is absent from `.env.example` and the README.

**Impact**
- Every restart/redeploy invalidates all sessions (forced logouts).
- Multiple instances cannot validate each other's cookies → random 401s behind a load balancer.
- The secret is not rotatable or auditable.

**Fix**
- Require `AUTH_SECRET` (≥32 random bytes, base64/hex) in production; throw at boot if missing.
- Document generation (`openssl rand -base64 48`).
- Support rotation (e.g., `AUTH_SECRET` + `AUTH_SECRET_PREVIOUS`) with a version tag in the token.
- Keep an explicit dev-only ephemeral fallback.

**Acceptance criteria**
- Production boot fails without `AUTH_SECRET`.
- Sessions issued before a restart remain valid after restart with the same secret.

---

## SEC-006 — Hardcoded Supabase configuration (P0)

**Evidence**
`getSupabasePublicConfig()` falls back to `supabase/client-config.json`, which contains a real project URL and publishable key. `isSupabaseConfigured()` therefore always returns true. `.env.example` also commits the same values and then duplicates the keys with empty values.

**Impact**
- The app can never run in local-only mode via configuration.
- Tests, forks, and previews silently talk to a live project.
- Duplicate keys make precedence ambiguous.
- The publishable key is public by design, but coupling the code to one project is an operational and supply-chain risk.

**Fix**
- Remove the JSON fallback; read only from env.
- Validate at boot: if `AUTH_PROVIDER=supabase`, require `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
- Clean `.env.example` to a single blank set per variable with comments.
- Delete or clearly mark `supabase/client-config.json` as a sample, not runtime config.

**Acceptance criteria**
- With no Supabase env, the app runs in local mode and never contacts Supabase.
- With Supabase env, exchange works and config is validated.

---

## SEC-007 — No rate limiting (P1)

**Evidence**
No throttling exists on login, register, forgot-password, OTP resend, Supabase exchange, or `/api/shared-link/[token]`.

**Impact**
Credential stuffing, password-guessing, email bombing, token-table growth, occasional-user enumeration, and cost amplification (Supabase `getUser` calls).

**Fix**
- Add a rate-limit layer keyed by IP + account/email (e.g., Upstash Redis, or an in-memory token bucket for single-instance launch).
- Apply stricter limits to login/forgot/resend and the exchange.
- Return `429` with `Retry-After`; log throttles.
- Invalidate/limit repeated reset tokens per account.

**Acceptance criteria**
- Exceeding the limit returns `429`.
- Tests simulate bursts and assert throttling.

---

## SEC-008 — Cookie hardening and malformed-cookie crash (P1)

**Evidence**
`buildSessionCookieHeader` hardcodes `SameSite=None; Secure; Partitioned`. `extractRawToken` calls `decodeURIComponent(cookieVal)` with no `try/catch`.

**Impact**
- `SameSite=None` is unnecessary for a first-party app and weakens CSRF defense-in-depth.
- `Partitioned` (CHIPS) adds browser compatibility risk and is not needed.
- A cookie value like `%` throws, turning every protected route into a 500.
- No `__Host-` prefix, no explicit domain/path policy.

**Fix**
- Use `SameSite=Lax` (or `Strict` for sensitive routes), `HttpOnly`, `Secure`, `Path=/`.
- Use `__Host-blocera_session` where infra allows (requires no `Domain`, `Secure`, `Path=/`).
- Wrap cookie decoding in `try/catch`; treat malformed values as unauthenticated.
- Make the cookie name/options configurable for tests.

**Acceptance criteria**
- Malformed cookie yields `401`, not `500`.
- Cookies are `Lax`, `HttpOnly`, `Secure`, `Path=/`.

---

## SEC-009 — Signed token returned in response body (P1)

**Evidence**
`register`, `login`, and `supabase-session` return `sessionToken` in JSON. The client stores it in a module-scoped variable and sends it as `Authorization: Bearer`.

**Impact**
This creates a second, non-`HttpOnly` copy of the session credential reachable by any XSS, defeating the primary benefit of the cookie. It also means the Bearer path bypasses CSRF by design.

**Fix**
- Prefer cookie-only sessions with CSRF protection.
- If a Bearer path is required for non-browser clients, issue scoped/short-lived tokens and document the trade-off.
- At minimum, stop returning the cookie token in browser auth responses.

**Acceptance criteria**
- Browser auth responses no longer expose the session token; cookie auth works end-to-end.

---

## SEC-010 — Supabase account lifecycle (P0)

**Evidence**
- `delete-account` deletes only the local SQLite user and clears the cookie. The client calls `supabase.auth.signOut()`, not a delete.
- `reset-password` updates `password_hash` for any token owner, including `auth_provider='supabase'`.
- `forgot-password` issues local tokens for Supabase users.
- `change-password` correctly blocks Supabase users, showing the inconsistency.

**Impact**
- A "deleted" user's Supabase identity persists and recreates a workspace on next sign-in (data resurrects; not a real deletion).
- A Supabase user can acquire a local password and then authenticate through the local login path, bypassing Supabase (and its verification).
- Fails GDPR/CCPA expectations for account deletion.

**Fix**
- On delete: call Supabase Admin API (`DELETE /auth/v1/admin/users/{id}`) with `SUPABASE_SERVICE_ROLE_KEY`, delete all local sessions/tokens, then cascade-delete local data in a transaction.
- In Supabase mode: disable local forgot/reset; use Supabase recovery.
- Add tests for provider gating and cascade.

**Acceptance criteria**
- Deletion removes both identities and all offline sessions.
- Supabase users cannot obtain a local password.

---

## SEC-011 — Email verification not enforced (P1)

**Evidence**
Registration creates a session immediately and never blocks use on `email_verified`. Supabase exchange sets `email_verified` but does not require it.

**Impact**
Unverified identities can create content and (with SEC-003) interact with verified accounts. If product policy requires verification, this is a gap.

**Fix**
- Decide policy: either enforce `emailVerified` before provisioning, or explicitly document that verification is optional.
- If enforced, return a `403 verification_required` and gate the exchange.

**Acceptance criteria**
- Policy is encoded and tested.

---

## SEC-012 — Public configuration disclosure (P1)

**Evidence**
`/api/health` returns `hasUsers`, `authProvider`, and the full capabilities object (whether Stripe/SMTP are configured).

**Impact**
Low-severity reconnaissance (whether the instance is initialized, which integrations exist).

**Fix**
- Keep a minimal public liveness endpoint (`{ ok: true }`).
- Move detailed capabilities behind auth or an internal token.

**Acceptance criteria**
- Public health does not reveal user count or integration state.

---

## SEC-013 — Inconsistent password policy (P2)

**Evidence**
`signInSchema` min 6; `createAccountSchema` min 8 + digit; `resetPasswordSchema` min 8 with no digit; `change-password` min 8 + digit.

**Impact**
Confusing UX and weaker guarantees on some paths.

**Fix**
Define one `passwordSchema` and reuse it everywhere (or intentionally document exceptions).

**Acceptance criteria**
- A single schema is the source of truth.
