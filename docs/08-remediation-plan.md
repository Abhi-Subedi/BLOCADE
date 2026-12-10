# 08 — Remediation Plan & Backlog

This is the execution plan. Work top to bottom; each phase ends at a gate that must pass before the next begins. The [backlog](#backlog) is the single list of work items.

- **Rule:** every item ships with a regression test that fails before the fix.
- **Rule:** no phase is "done" until the full gate suite passes (`tsc`, `eslint`, build, tests) and the item status is updated here.
- **References:** findings link to the audit documents that contain evidence and detailed fix notes.

---

## Phase overview

| Phase | Goal | Items | Exit gate |
|-------|------|-------|-----------|
| 0 | Guardrails: config, secrets, CI, env | SEC-005, SEC-006, OPS-004, OPS-005, OPS-007, TEST-002, TEST-003, TEST-004 | Prod boot fails on missing config; CI runs all gates; no test touches the network |
| 1 | Auth lockdown (P0 + auth P1s) | SEC-001, SEC-002, SEC-003, SEC-004, SEC-007, SEC-008, SEC-009, SEC-010, SEC-011, SEC-012, SEC-013 | One provider per env; no token disclosure; CSRF on all auth; reset/deletion correct |
| 2 | Billing lockdown | BILL-001 … BILL-008 | Paid plans only via Stripe; no card data; correct prices; webhook idempotent |
| 3 | Data, email, ops | DATA-001 … DATA-005, OPS-001, OPS-002, OPS-003, OPS-008 | Transactions, backups, real email, headers, logging, migrations |
| 4 | Frontend privacy & session UX | FE-001 … FE-004, FE-007 … FE-010 | No user content in localStorage; no cross-account flash; sane Supabase client |
| 5 | Scale & polish | DATA-006 … DATA-010, BILL-007, BILL-008, FE-005, FE-006, OPS-006, OPS-009, OPS-010, TEST-005 … TEST-007 | Maintainability, collaboration model, E2E, cleanup |

> BILL-008 appears in Phase 2 and Phase 5 because the minimum lifecycle handling is a launch requirement while the customer portal/dunning polish is not.

---

## Phase 0 — Guardrails

**Why first:** every later fix depends on being able to run the app in a known mode, with a stable secret, and on CI catching regressions.

1. **SEC-005 (P0) — require `AUTH_SECRET`.**
   - Add `AUTH_SECRET` to env reference and `.env.example`.
   - Throw at module load/boot in production if missing or `< 32` chars.
   - Document generation: `openssl rand -base64 48`.
   - Optional rotation: `AUTH_SECRET_PREVIOUS` + version byte in the token.

2. **SEC-006 (P0) — remove hardcoded Supabase fallback.**
   - Delete the `supabase/client-config.json` fallback from `lib/supabase/config.ts`.
   - `isSupabaseConfigured()` returns true only when both env vars exist and parse as a URL/key.
   - Boot validation: `AUTH_PROVIDER=supabase` requires Supabase env; `AUTH_PROVIDER=local` forbids it (or ignores it with a warning).

3. **OPS-005 / OPS-004 / OPS-007 — toolchain and env hygiene.**
   - Rewrite `.env.example` (see [11-environment-reference.md](11-environment-reference.md)): one blank entry per var, no real project values.
   - Rename package to `blocera`; add `engines` (`>=22.5 <25`) and `.nvmrc`; pin one package manager and lockfile; add `test` script; fix `clean`; ignore `tsconfig.tsbuildinfo`; remove duplicate ESLint config.
   - Decide on `firebase-tools`/`@google/genai` (remove if unused) to clear `EBADENGINE` and skipped install scripts.

4. **TEST-002 / TEST-003 / TEST-004 — test infrastructure and CI.**
   - Mock `verifySupabaseAccessToken`; force `AUTH_PROVIDER=local` in local suites; add a network guard so no test can call Supabase.
   - Add CI: clean install → `tsc --noEmit` → `eslint .` → unit/API tests → `next build` → security regression suite → secret/dependency scan.
   - Provide a `localStorage` stub or disable persistence under test; assert no console warnings.

**Exit gate:** production boot fails without `AUTH_SECRET`; no Supabase env means no Supabase network traffic; CI is required to merge and is green on `main`.

---

## Phase 1 — Auth lockdown

**Order matters:** 002 first (single provider), then 004 (CSRF), then 001/003/010 (token and identity lifecycle), then the P1s.

1. **SEC-002 (P0) — `AUTH_PROVIDER` gate.**
   - Add `AUTH_PROVIDER=supabase|local` (default: `local` in dev, required in prod).
   - In `supabase` mode, `register`, `login`, `forgot-password`, `reset-password`, `verify-email`, `change-password` return `404`.
   - In `local` mode, `supabase-session` returns `404`.
   - Refuse to start if both providers could be active.

2. **SEC-004 (P0) — CSRF on the exchange.**
   - `supabase-session` calls `isCsrfValid(req)` and additionally requires a same-origin `Origin` or `X-Requested-With`.
   - Add the same check to every cookie-authenticated mutation (see [12-api-inventory.md](12-api-inventory.md)); today only some auth routes check it.
   - Prefer `SameSite=Lax` so cross-site POSTs cannot carry the cookie.

3. **SEC-001 (P0) — stop returning reset tokens.**
   - Production response is generic and identical for existing/non-existing emails.
   - `previewToken` only when `NODE_ENV !== 'production'` **and** `ALLOW_DEV_TOKEN_PREVIEW=1`.
   - In Supabase mode, use Supabase recovery and never issue local reset tokens.

4. **SEC-003 (P0) — safe identity linking.**
   - Link by email only when both Supabase `email_confirmed_at` and local `email_verified=1`; write an audit event.
   - Otherwise create a distinct identity keyed by `supabase_user_id`; on email collision, return a deterministic conflict and require an explicit merge.
   - Add a case-insensitive unique index on email (DATA-009).

5. **SEC-010 (P0) — account lifecycle.**
   - Deletion calls Supabase Admin `DELETE /auth/v1/admin/users/{id}` with `SUPABASE_SERVICE_ROLE_KEY`, revokes all local sessions/tokens, then cascades local data in a transaction.
   - Supabase users can never set a local password (block `forgot/reset/change-password`).
   - Reset flow in Supabase mode re-sets the Supabase password via recovery, not the local hash.

6. **SEC-007 / SEC-008 / SEC-009 / SEC-011 / SEC-012 / SEC-013 (P1/P2).**
   - Rate-limit login/register/forgot/resend/exchange/shared-link by IP + account; `429` + `Retry-After`.
   - Cookie: `HttpOnly; Secure; SameSite=Lax; Path=/` (optionally `__Host-`), configurable for tests; wrap `decodeURIComponent` in `try/catch` → `401`.
   - Stop returning `sessionToken` in browser responses; document any Bearer path separately.
   - Decide and encode email-verification policy (enforce or document optional).
   - Reduce `/api/health` to `{ ok: true }` (or protect details).
   - Single `passwordSchema` reused everywhere.

**Exit gate:** security regression suite covers SEC-001…SEC-013; local endpoints unreachable in Supabase mode; cross-origin exchange returns 403; a deleted user cannot sign back in and resurrect data.

---

## Phase 2 — Billing lockdown

1. **BILL-001 (P0):** `demo-checkout` and local `select-plan` persistence require `DEMO_BILLING_MODE=1`; production returns `403/404`. Paid plans only from verified Stripe webhooks.
2. **BILL-002 (P0):** delete `add-card` and all `cardNumber`/`cvc` fields/schemas; use Stripe Elements/Payment Element; store only Stripe IDs/last4/brand/expiry. Add a CI grep guard.
3. **BILL-003 (P0):** replace inline `price_data` with Stripe Price IDs (`STRIPE_PRICE_PRO_MONTH`, `…_YEAR`, `STRIPE_PRICE_TEAM_MONTH`, `…_YEAR`); assert UI/checkout parity in a test.
4. **BILL-004 (P0):** timestamp tolerance (±5 min), idempotency table for `event.id`, handle `checkout.session.completed`, `customer.subscription.updated|deleted`, `invoice.payment_failed|paid`, refunds; validate `livemode` and metadata.
5. **BILL-005 / BILL-006 (P1):** production without Stripe offers Free only; new accounts start `Free` with no invoices/payment methods/team members; seed data behind `DEMO_MODE`.
6. **BILL-007 / BILL-008 (P2):** integer minor units, provider IDs, server-side price source; add Customer Portal and dunning/cancellation handling.

**Exit gate:** fresh production signup is Free with zero billing artifacts; a forged request cannot grant a plan; replaying a webhook is a no-op; yearly totals match published prices.

---

## Phase 3 — Data, email, ops

1. **DATA-001 (P0):** `withTransaction()` helper (`BEGIN IMMEDIATE`); wrap register, provisioning, reset, delete, bulk operations; make provisioning idempotent.
2. **OPS-001 (P1):** replace the fake mailer with a provider adapter (Resend/Postmark/SES or Supabase Auth email); return `delivered:false` + typed error on failure; timeouts, retries, logs.
3. **DATA-003 / OPS-008 (P1):** pin Node LTS; add migrations (`user_version` or table); `busy_timeout`, WAL, `foreign_keys`; automated backups + a real restore drill; define RPO/RTO.
4. **DATA-002 (P1):** split hydrate (lists/excerpts) from page content (`GET /api/pages/:id`); paginate; size limits (`413`); compression/ETag.
5. **DATA-004 (P1):** production seeding cleanup (see BILL-006).
6. **DATA-005 (P1):** delete `supabase/schema.sql` or make it the canonical, tested schema for the Postgres migration.
7. **OPS-003 (P1):** security headers (`CSP`, `HSTS`, `nosniff`, `frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`), `poweredByHeader:false`, `eslint.ignoreDuringBuilds:false`.
8. **OPS-002 (P1):** structured logs + request IDs + auth/billing audit trail + error tracking + alerts.

**Exit gate:** a forced failure mid-registration leaves zero partial rows; a restore from backup is verified; real email arrives in staging; headers verified by test.

---

## Phase 4 — Frontend privacy & session UX

1. **FE-001 / FE-002 (P1):** persist only UI preferences; clear store + drafts synchronously on logout/delete; never render content while `authStatus === 'loading'`.
2. **FE-003 (P1):** exchange only on `SIGNED_IN` or when `/api/auth/me` says unauthenticated; make `createSession` idempotent per Supabase session; prune sessions.
3. **FE-004 (P1):** `flowType: 'pkce'`; cookie-backed storage (or `@supabase/ssr`) so reloads work; avoid a second long-lived token store.
4. **FE-007 … FE-010 (P2):** middleware/route protection (or explicit read-only demo), hide the "Flow View" switcher in production, map provider errors to friendly text, queue/flag failed writes and handle 401.

**Exit gate:** logout leaves no user content in `localStorage`; reload preserves the Supabase session; guests cannot reach private routes; no stale-account flash.

---

## Phase 5 — Scale & polish

- **DATA-006:** safe `parseJson` with fallbacks/validation for every JSON column.
- **DATA-007:** full UUID/ULID IDs; reject client-supplied IDs without validation.
- **DATA-008:** real membership/share model (`workspace_members`, `resource_shares`), authorization in every route, revocable/expiring share tokens, or hide collaboration UI.
- **DATA-009 / DATA-010:** case-insensitive unique email; unique username if user-facing.
- **FE-005:** shared `extractPreviewText`/`slugify`; **FE-006:** consistent persistence (resolved by FE-001).
- **OPS-006 / OPS-009 / OPS-010:** rewrite README, remove dead deps/remote patterns, verify transpile config.
- **TEST-005 / TEST-006 / TEST-007:** webhook/sharing/rate-limit/size tests, lint gate, Playwright E2E for auth + editor.
- **ADR-002 scale step:** `lib/server/repositories/*` with SQLite and Postgres adapters; move production data to Supabase Postgres.

---

<a id="backlog"></a>
## Backlog

Status values: `todo` · `in-progress` · `blocked` · `done`. Update this table as work lands.

### Phase 0 — Guardrails

| ID | Sev | Area | Fix (summary) | Acceptance | Evidence | Depends on | Status |
|----|-----|------|---------------|------------|----------|------------|--------|
| SEC-005 | P0 | Auth | Require `AUTH_SECRET` ≥32 bytes in prod; optional rotation | Prod boot fails when missing; sessions survive restart | [02](02-audit-authentication.md#sec-005--ephemeral-session-secret-p0) | — | done |
| SEC-006 | P0 | Auth | Remove hardcoded Supabase fallback; env-only config | No env → local mode, zero Supabase traffic | [02](02-audit-authentication.md#sec-006--hardcoded-supabase-configuration-p0) | — | done |
| OPS-004 | P2 | Ops | Package/scripts/lockfile/ESLint/toolchain cleanup | `npm test` exists; one lockfile; `engines` set | [06](06-audit-build-ops.md#ops-004--packagetoolchain-hygiene-p2) | — | done |
| OPS-005 | P2 | Ops | Rewrite `.env.example`; blank values + all vars | No real keys committed; every var documented | [06](06-audit-build-ops.md#ops-005--environment-example-p2), [11](11-environment-reference.md) | SEC-005, SEC-006 | done |
| OPS-007 | P1 | Ops | Pin Node LTS; resolve install scripts/native deps | Clean CI install with no EBADENGINE | [06](06-audit-build-ops.md#ops-007--runtime-and-native-modules-p1) | OPS-004 | done |
| TEST-002 | P1 | Testing | Mock token verification; block network in tests | Suite passes offline | [07](07-audit-testing.md#test-002--live-network-dependency-p1) | SEC-006 | done |
| TEST-003 | P1 | Testing | Add CI pipeline with all gates | Merge blocked on failure | [07](07-audit-testing.md#test-003--no-ci-p1) | OPS-004, OPS-007 | done |
| TEST-004 | P2 | Testing | localStorage stub / disable persist in tests | No persist warnings | [07](07-audit-testing.md#test-004--zustand-warnings-p2) | — | done |

### Phase 1 — Auth lockdown

| ID | Sev | Area | Fix (summary) | Acceptance | Evidence | Depends on | Status |
|----|-----|------|---------------|------------|----------|------------|--------|
| SEC-001 | P0 | Auth | Never return reset tokens in prod; generic response | Identical response for existing/missing email | [02](02-audit-authentication.md#sec-001--password-reset-token-disclosure-p0) | SEC-002 | done |
| SEC-002 | P0 | Auth | `AUTH_PROVIDER` gates local vs Supabase endpoints | One provider per env, tested | [02](02-audit-authentication.md#sec-002--dual-auth-providers-p0), [09](09-adr-auth-model.md) | SEC-006 | done |
| SEC-003 | P0 | Auth | Link identity only when both sides verified; conflict path | Unverified email never inherits an account | [02](02-audit-authentication.md#sec-003--email-based-identity-merge-enables-takeover-p0) | SEC-002 | done |
| SEC-004 | P0 | Auth | CSRF/origin check on exchange and cookie mutations | Cross-origin exchange `403` | [02](02-audit-authentication.md#sec-004--login-csrf--session-fixation-on-the-exchange-p0) | — | done |
| SEC-007 | P1 | Auth | Rate-limit auth + shared-link endpoints | Burst → `429` + `Retry-After` | [02](02-audit-authentication.md#sec-007--no-rate-limiting-p1) | SEC-004 | done |
| SEC-008 | P1 | Auth | `Lax` cookie, `__Host-`, safe decode, configurable | Malformed cookie → `401` | [02](02-audit-authentication.md#sec-008--cookie-hardening-and-malformed-cookie-crash-p1) | SEC-004 | done |
| SEC-009 | P1 | Auth | Stop returning session token in browser JSON | Cookie-only browser auth | [02](02-audit-authentication.md#sec-009--signed-token-returned-in-response-body-p1) | SEC-008 | done |
| SEC-010 | P0 | Auth | Supabase Admin delete; block local password for Supabase users | Deletion removes both identities; no local password | [02](02-audit-authentication.md#sec-010--supabase-account-lifecycle-p0) | SEC-002, SEC-003 | done |
| SEC-011 | P1 | Auth | Decide/enforce email-verification policy | Policy encoded + tested | [02](02-audit-authentication.md#sec-011--email-verification-not-enforced-p1) | SEC-002 | done |
| SEC-012 | P1 | Auth | Minimal public health endpoint | No user count/integration state exposed | [02](02-audit-authentication.md#sec-012--public-configuration-disclosure-p1) | — | done |
| SEC-013 | P2 | Auth | Single `passwordSchema` | One source of truth | [02](02-audit-authentication.md#sec-013--inconsistent-password-policy-p2) | — | done |

### Phase 2 — Billing

| ID | Sev | Area | Fix (summary) | Acceptance | Evidence | Depends on | Status |
|----|-----|------|---------------|------------|----------|------------|--------|
| BILL-001 | P0 | Billing | Gate demo checkout/self-upgrade behind `DEMO_BILLING_MODE` | Prod rejects demo actions | [03](03-audit-billing.md#bill-001--demo-checkout-bypass-p0) | SEC-002 | done |
| BILL-002 | P0 | Billing | Remove raw card fields; use Stripe Elements | No PAN/CVC reaches server | [03](03-audit-billing.md#bill-002--raw-card-data-p0) | — | done |
| BILL-003 | P0 | Billing | Stripe Price IDs; correct yearly totals | Yearly totals match UI | [03](03-audit-billing.md#bill-003--stripe-yearly-pricing-p0) | — | done |
| BILL-004 | P0 | Billing | Timestamp tolerance, idempotency, full lifecycle | Replay is a no-op; cancellation downgrades | [03](03-audit-billing.md#bill-004--webhook-integrity-p0) | DATA-001 | done |
| BILL-005 | P1 | Billing | No paid plans when Stripe unconfigured in prod | Prod without Stripe = Free only | [03](03-audit-billing.md#bill-005--local-plan-self-upgrade-p1) | BILL-001 | done |
| BILL-006 | P1 | Billing | Clean signup: Free, no fake invoices/cards/team | New account has zero billing artifacts | [03](03-audit-billing.md#bill-006--seeded-fake-billing-data-p1) | DATA-004 | done |
| BILL-007 | P2 | Billing | Integer minor units, provider IDs, one price source | Consistent formatting/reconciliation | [03](03-audit-billing.md#bill-007--consistency-and-formatting-p2) | BILL-003 | in-progress |
| BILL-008 | P2 | Billing | Customer Portal, dunning, refunds, proration | Lifecycle covered end-to-end | [03](03-audit-billing.md#bill-008--subscription-lifecycle-p2) | BILL-004 | done |

### Phase 3 — Data, email, ops

| ID | Sev | Area | Fix (summary) | Acceptance | Evidence | Depends on | Status |
|----|-----|------|---------------|------------|----------|------------|--------|
| DATA-001 | P0 | Data | Transactional multi-row writes; idempotent provisioning | Forced failure leaves no partial rows | [04](04-audit-data-api.md#data-001--missing-transactions-p0) | — | done |
| DATA-002 | P1 | Data | Split hydrate from content; paginate; size limits | Initial hydrate excludes page bodies; `413` on oversize | [04](04-audit-data-api.md#data-002--snapshot-scaling-and-payload-limits-p1) | — | in-progress |
| DATA-003 | P1 | Data | Migrations, `busy_timeout`, pinned runtime | Predictable migrations; no `SQLITE_BUSY` | [04](04-audit-data-api.md#data-003--sqlite-operations-p1) | OPS-007 | done |
| DATA-004 | P1 | Data | Production seeding gate | Clean production workspace | [04](04-audit-data-api.md#data-004--seeded-fake-data-and-default-pro-p1) | BILL-006 | done |
| DATA-005 | P1 | Data | Delete or canonicalize `supabase/schema.sql` | No drift/misleading schema | [04](04-audit-data-api.md#data-005--unused-supabase-schema-p1) | ADR-002 | done |
| OPS-001 | P1 | Ops | Real email adapter; truthful delivery status | Failure returns `delivered:false`; staging send verified | [06](06-audit-build-ops.md#ops-001--email-delivery-is-not-implemented-p1) | ADR-002 | done |
| OPS-002 | P1 | Ops | Structured logs, request IDs, audit trail, error tracking | Auth/billing events queryable | [06](06-audit-build-ops.md#ops-002--observability-p1) | — | done |
| OPS-003 | P1 | Ops | Security headers; lint in build | Headers verified by test; lint blocks build | [06](06-audit-build-ops.md#ops-003--security-headers-and-build-config-p1) | TEST-003 | done |
| OPS-008 | P1 | Ops | Backup/restore + DR drill | Restore verified; RPO/RTO documented | [06](06-audit-build-ops.md#ops-008--backup--dr-p1), [10](10-adr-infrastructure.md) | DATA-003 | in-progress |

### Phase 4 — Frontend

| ID | Sev | Area | Fix (summary) | Acceptance | Evidence | Depends on | Status |
|----|-----|------|---------------|------------|----------|------------|--------|
| FE-001 | P1 | Frontend | Persist UI prefs only; no cross-account flash | No content in localStorage; no stale render | [05](05-audit-frontend.md#fe-001--localstorage-workspace--cross-account-flash-p1) | — | done |
| FE-002 | P1 | Frontend | Namespaced, expiring drafts; clear on logout | Logout removes drafts | [05](05-audit-frontend.md#fe-002--editor-drafts-survive-logout-p1) | FE-001 | done |
| FE-003 | P1 | Frontend | Exchange on sign-in only; idempotent sessions | Refresh creates no session row | [05](05-audit-frontend.md#fe-003--hydration-churn-and-race-p1) | FE-004 | done |
| FE-004 | P1 | Frontend | PKCE + cookie-backed storage | Reload preserves session; recovery works | [05](05-audit-frontend.md#fe-004--implicit-flow--memory-storage-p1) | SEC-008 | done |
| FE-007 | P2 | Frontend | Route protection or explicit demo mode | Private routes redirect guests | [05](05-audit-frontend.md#fe-007--no-route-protection-p2) | SEC-004 | done |
| FE-008 | P2 | Frontend | Hide "Flow View" in production | Not present in prod build | [05](05-audit-frontend.md#fe-008--demo-screen-switcher-in-production-p2) | — | done |
| FE-009 | P2 | Frontend | Friendly error mapping | No raw provider text | [05](05-audit-frontend.md#fe-009--raw-provider-errors-p2) | — | done |
| FE-010 | P2 | Frontend | Queue/flag failed writes; handle 401 | Unsynced state visible; re-auth on 401 | [05](05-audit-frontend.md#fe-010--sync-failure-handling-p2) | FE-003 | done |

### Phase 5 — Scale & polish

| ID | Sev | Area | Fix (summary) | Acceptance | Evidence | Depends on | Status |
|----|-----|------|---------------|------------|----------|------------|--------|
| DATA-006 | P2 | Data | Safe JSON parsing with validation | Corrupt row degrades, not 500s | [04](04-audit-data-api.md#data-006--unguarded-json-parsing-p2) | DATA-002 | done |
| DATA-007 | P2 | Data | Full UUID/ULID IDs | No truncated IDs | [04](04-audit-data-api.md#data-007--id-entropy-p2) | — | done |
| DATA-008 | P1 | Data | Real membership/share authorization model | Grantee access works; others denied | [04](04-audit-data-api.md#data-008--collaboration-is-cosmetic-p1) | DATA-005 | todo |
| DATA-009 | P2 | Data | Case-insensitive unique email | No duplicate casing variants | [04](04-audit-data-api.md#data-009--data-010--uniqueness-p2) | DATA-003 | done |
| DATA-010 | P2 | Data | Unique username if user-facing | Conflicts return 409 | [04](04-audit-data-api.md#data-009--data-010--uniqueness-p2) | DATA-003 | todo |
| FE-005 | P2 | Frontend | Shared preview/slug helpers | One implementation | [05](05-audit-frontend.md#fe-005--duplicated-preview-logic-p2) | — | todo |
| FE-006 | P2 | Frontend | Consistent persistence | Resolved by FE-001 | [05](05-audit-frontend.md#fe-006--inconsistent-persistence-p2) | FE-001 | done |
| OPS-006 | P2 | Ops | Rewrite README (UTF-8, accurate) | Docs match code | [06](06-audit-build-ops.md#ops-006--readme-p2) | — | done |
| OPS-009 | P2 | Ops | Remove dead deps or implement feature | No unused deps | [06](06-audit-build-ops.md#ops-009--dead-dependencies-p2) | OPS-004 | done |
| OPS-010 | P2 | Ops | Next config cleanup | No unused patterns | [06](06-audit-build-ops.md#ops-010--next-config-cleanup-p2) | — | done |
| TEST-001 | P1 | Testing | Security regression suite for all P0s | Tests fail before fix, pass after | [07](07-audit-testing.md#test-001--missing-security-regressions-p1) | Phases 0–4 | done |
| TEST-005 | P2 | Testing | Webhook/sharing/rate-limit/size tests | Routes covered | [07](07-audit-testing.md#test-005--route-coverage-gaps-p2) | Phases 2–3 | done |
| TEST-006 | P2 | Testing | Lint gate in CI/build | Lint blocks merge | [07](07-audit-testing.md#test-006--lint-gate-p2) | TEST-003 | done |
| TEST-007 | P2 | Testing | Playwright E2E for auth/editor | Core journeys automated | [07](07-audit-testing.md#test-007--e2e-p2) | Phase 4 | todo |

---

## Suggested commit/PR order

1. `chore: config guardrails (AUTH_SECRET, env, toolchain, CI)`
2. `fix(auth): single provider + CSRF + token disclosure` (SEC-002/004/001)
3. `fix(auth): safe identity linking + account lifecycle` (SEC-003/010)
4. `fix(auth): hardening (rate limit, cookies, token exposure, health, policy)`
5. `fix(billing): remove demo/card paths, real prices, webhook idempotency`
6. `fix(data): transactions + migrations + backups`
7. `feat(ops): email adapter + headers + observability`
8. `fix(fe): privacy-first persistence + Supabase client`
9. `chore: scale/collaboration/cleanup`

Each PR includes its regression tests and updates this backlog's Status column.
