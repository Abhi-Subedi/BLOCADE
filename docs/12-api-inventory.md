# 12 — API Inventory

Every route handler in the app, its authentication expectation, and its CSRF posture today versus the target.

**Auth column**
- `none` — public.
- `optional` — behaves differently for guests (usually returns starter/demo data).
- `required` — returns `401` without a valid session cookie or Bearer token.
- `signature` — verified by provider signature, not a user session.

**CSRF column (today)**
- `yes` — calls `isCsrfValid(req)`.
- `no` — does not check CSRF or `Origin`.
- `n/a` — read-only or signature/public endpoint.

> Today `requireAuth` accepts the `Authorization: Bearer <sessionToken>` path, which is inherently CSRF-exempt. The target is cookie-only browser auth with CSRF on **every** state-changing request (SEC-004/SEC-009).

---

## Authentication

| Route | Methods | Auth | CSRF today | CSRF target | Notes |
|-------|---------|------|------------|-------------|-------|
| `/api/auth/register` | POST | none | yes | yes | Local accounts only. Must return `404` when `AUTH_PROVIDER=supabase` (SEC-002). |
| `/api/auth/login` | POST | none | yes | yes | Local only; must be disabled in Supabase mode (SEC-002). No rate limit (SEC-007). |
| `/api/auth/logout` | POST | optional | yes | yes | Clears the session cookie and revokes the session. |
| `/api/auth/me` | GET | optional | n/a | n/a | Returns snapshot for the cookie session; guests get starter data. Used by the hydrator. |
| `/api/auth/forgot-password` | POST | none | yes | yes | Returns `previewToken` in preview mode (SEC-001). Local mode only; Supabase uses recovery. |
| `/api/auth/reset-password` | POST | none (token) | yes | yes | Currently resets `password_hash` even for Supabase users (SEC-010). Local mode only. |
| `/api/auth/verify-email` | POST | optional (token) | yes | yes | Accepts a token or an authenticated session. Enforces no verification policy (SEC-011). |
| `/api/auth/change-password` | POST | required | **no** | yes | Blocks Supabase users. Add CSRF + rate limit. |
| `/api/auth/delete-account` | POST | required | **no** | yes | Deletes only local data today; must also delete the Supabase identity (SEC-010). |
| `/api/auth/supabase-session` | POST | none | **no** | yes | Exchange endpoint. Must add CSRF/Origin and disable in local mode (SEC-002/SEC-004). Creates a session row per call (FE-003). |

## Content

| Route | Methods | Auth | CSRF today | CSRF target | Notes |
|-------|---------|------|------------|-------------|-------|
| `/api/workspace` | GET | optional | n/a | n/a | `GET` returns starter snapshot for guests. |
| `/api/workspace` | PATCH | required | **no** | yes | Profile/workspace/settings updates. Validate field sizes. |
| `/api/workspace` | POST | required | **no** | yes | Workspace actions (clear/reseed/import as implemented). Gate demo actions in production. |
| `/api/notebooks` | POST | required | **no** | yes | Create notebook. |
| `/api/notebooks/[id]` | PATCH, DELETE | required | **no** | yes | Ownership check must be enforced server-side (verify with DATA-008 tests). |
| `/api/folders` | POST | required | **no** | yes | Create folder. |
| `/api/folders/[id]` | PATCH, DELETE | required | **no** | yes | Ownership required. |
| `/api/pages` | POST | required | **no** | yes | Create page. Enforce content size limit (DATA-002). |
| `/api/pages/bulk` | POST | required | **no** | yes | Bulk operations; wrap in a transaction (DATA-001) and cap batch size. |
| `/api/pages/[id]` | PATCH, DELETE | required | **no** | yes | Page content update/delete; content size limit. |
| `/api/templates` | POST, PATCH | required | **no** | yes | Template create/apply. |
| `/api/templates/[id]` | DELETE | required | **no** | yes | Template delete. |
| `/api/sharing` | POST, PATCH | required | **no** | yes | Invite/share/accept. No real authorization model yet (DATA-008). |
| `/api/shared-link/[token]` | GET | none | n/a | n/a | Public read of a shared item when `link_access='anyone'`. Add rate limiting and expiry/revocation (SEC-007, DATA-008). |

## Billing

| Route | Methods | Auth | CSRF today | CSRF target | Notes |
|-------|---------|------|------------|-------------|-------|
| `/api/billing` | POST | required | **no** | yes | Actions: `select-plan`, `invite-member`, `add-card`, `demo-checkout`. Remove raw-card actions (BILL-002); gate demo paths (BILL-001/BILL-005). |
| `/api/billing` | PATCH | required | **no** | yes | Actions: `set-cycle`, `update-member-role`, `set-default-card`. Demo-only card actions removed. |
| `/api/billing` | DELETE | required | **no** | yes | Remove team member or payment method. Must not allow removing the owner/last admin. |
| `/api/billing/webhook` | POST | signature | n/a | n/a | Stripe signature check only. Add timestamp tolerance + idempotency (BILL-004). Must not require a session. |

## Ops

| Route | Methods | Auth | CSRF today | CSRF target | Notes |
|-------|---------|------|------------|-------------|-------|
| `/api/health` | GET | none | n/a | n/a | Currently leaks user count and integration state (SEC-012). Reduce to liveness or protect. |

---

## Cross-cutting expectations (target)

1. **All `/api/*` POST/PATCH/PUT/DELETE** require either (a) a valid same-origin session with a passing CSRF check, or (b) a verified provider signature (webhook only).
2. **Ownership/authorization** is checked on every resource route, not inferred from workspace ID in the body. Return `404` (not `403`) for resources the caller cannot see, to avoid enumeration.
3. **Validation:** Zod schema per route; reject unknown/oversized bodies with `400`/`413`.
4. **Rate limits** on auth, sharing, shared-link, and billing mutations (`429` + `Retry-After`).
5. **Idempotency** on webhook and bulk operations.
6. **Errors:** no stack traces or provider internals in responses; log with a request ID.
7. **Provider gating** (SEC-002): local auth routes `404` in Supabase mode; `supabase-session` `404` in local mode.
8. **Method not exported** → Next returns `405` automatically; keep it that way.

## Request/response conventions

- JSON in, JSON out (`application/json`).
- Success: `{ ok: true, ... }` or the resource.
- Failure: `{ error: string }` with an appropriate status.
- Auth failures: `401`; authorization: `403`/`404`; validation: `400`; conflicts: `409`; throttling: `429`.
- The session cookie is `HttpOnly`, so browser clients must not expect the token in the body (SEC-009).
