# 07 — Audit: Testing & Quality

Scope: existing test coverage, gaps for the audited flows, flakiness, and CI.

## Current coverage

- `tests/workspace.test.ts` — Zod schemas, URL safety, Zustand store journeys, service adapters.
- `tests/api-backend.test.ts` — password hashing, TipTap sanitization, 401/403 enforcement, a full local register→verify→CRUD→share→billing→reset→delete lifecycle, and Supabase provisioning.

Result: **14 pass / 0 fail** (Bun 1.4.5), plus zustand persist warnings.

## Findings summary

| ID | Severity | Finding | Location |
|----|----------|---------|----------|
| TEST-001 | P1 | No security regression tests for the P0 findings | `tests/` |
| TEST-002 | P1 | Suite makes a live Supabase network call | `tests/api-backend.test.ts:394-400` |
| TEST-003 | P1 | No CI pipeline enforcing gates | repo |
| TEST-004 | P2 | Zustand persist warnings pollute output | test env |
| TEST-005 | P2 | No route-level tests for billing webhooks, sharing authz, or rate limits | `tests/` |
| TEST-006 | P2 | Build skips lint, so lint never gates merges | `next.config.ts` |
| TEST-007 | P2 | No E2E/browser tests for auth + editor flows | repo |

---

## TEST-001 — Missing security regressions (P1)

Add tests that fail before the fixes and pass after:

- SEC-001: `forgot-password` response has no token in production mode; identical for existing/missing email.
- SEC-002: local endpoints return 404/403 in `AUTH_PROVIDER=supabase`.
- SEC-003: unverified/mismatched email never links to an existing user.
- SEC-004: cross-origin `supabase-session` returns 403.
- SEC-005: boot fails without `AUTH_SECRET` in production.
- SEC-006: with no Supabase env, no network call occurs and local mode is active.
- SEC-007: burst requests return 429.
- SEC-008: malformed cookie returns 401, not 500.
- SEC-010: deletion removes Supabase identity (mocked) and all sessions; reset blocked for Supabase users.
- BILL-001: demo-checkout forbidden in production.
- BILL-002: no route accepts `cardNumber`/`cvc`.
- BILL-003: yearly prices equal published totals.
- BILL-004: duplicate/stale webhook events are no-ops.
- DATA-001: forced mid-provisioning failure leaves no partial rows.

---

## TEST-002 — Live network dependency (P1)

`supabaseSessionPost` with an invalid token calls `verifySupabaseAccessToken` → `isSupabaseConfigured()` is true (SEC-006) → a real request to the committed project.

**Fix**
- Inject/mock `verifySupabaseAccessToken`.
- Set `AUTH_PROVIDER=local` for local tests.
- Ensure no test can reach the network (block via a fetch mock/guard).

---

## TEST-003 — No CI (P1)

Add a pipeline that runs on every PR:
1. clean install (with install scripts configured),
2. `tsc --noEmit`,
3. `eslint .`,
4. unit + API tests,
5. production build,
6. security regression suite,
7. dependency audit / secret scan.

Fail the merge on any failure.

---

## TEST-004 — Zustand warnings (P2)

The test process has no `localStorage`. Provide a storage stub or disable persistence under test. Assert no console warnings.

---

## TEST-005 — Route coverage gaps (P2)

Add:
- webhook signature/staleness/duplicate tests,
- sharing authorization (a non-owner cannot read/modify another workspace),
- rate-limit tests,
- content size limit tests,
- account deletion cascade tests.

---

## TEST-006 — Lint gate (P2)

Keep `eslint.ignoreDuringBuilds: false` after CI lint is green so merges cannot regress silently.

---

## TEST-007 — E2E (P2)

Add Playwright/Cypress for:
- Supabase sign-up → verify → onboarding → create page → reload persistence,
- password recovery,
- logout clears local data,
- guest cannot mutate.

---

## Test infrastructure recommendations

- Migrate from `bun:test` to Vitest (or add Bun to CI) so `npm test` works with the documented toolchain.
- Provide a `createTestDb()` that always uses a temp file/`:memory:` and never the global singleton.
- Add a `withEnv()` helper to test production-mode behavior (`NODE_ENV`, `AUTH_PROVIDER`, missing secrets).
- Add fixtures for Supabase token verification instead of live calls.
