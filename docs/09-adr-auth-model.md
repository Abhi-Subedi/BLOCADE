# ADR-001 — Authentication Model

- **Status:** Accepted (product owner, current session)
- **Date:** 2026-12-08
- **Supersedes:** implicit dual-provider behavior in the prototype

## Context

The app currently runs **two authentication systems at the same time**:

- Supabase Auth (browser sign-in → `/api/auth/supabase-session` → local session cookie)
- A bespoke SQLite email/password system (`/api/auth/register`, `/api/auth/login`, scrypt hashes, `auth_tokens`)

The UI hides the local forms when Supabase is "configured", but the API endpoints remain reachable. Because `isSupabaseConfigured()` is permanently true (hardcoded fallback, SEC-006), the local system is simultaneously hidden *and* live. This creates auth bypass, identity-merge, and verification problems (SEC-002, SEC-003).

## Decision

**Production uses Supabase Auth exclusively. Local SQLite auth is a development-only capability.**

- `AUTH_PROVIDER=supabase` in production.
  - `/api/auth/register`, `/api/auth/login`, `/api/auth/forgot-password`, `/api/auth/reset-password`, `/api/auth/verify-email` (local token flows) must return `404`/`403` or be excluded from the build.
  - All identity comes from a verified Supabase access token.
- `AUTH_PROVIDER=local` is the default for local development and test.
  - Local auth endpoints are enabled only in this mode.
  - Supabase exchange is disabled/absent.
- The mode must be explicit. Do **not** infer it from whichever env keys happen to exist.

## Required implementation details

1. Add `AUTH_PROVIDER` env var (`supabase | local`), validated at boot.
2. Gate every local-auth route and UI branch on `AUTH_PROVIDER === 'local'`.
3. Do not allow email-based linking of a Supabase identity to an existing local password account unless both sides are verified and the link is explicit (SEC-003).
4. Normalize all identity lookups on `supabase_user_id` in production.
5. Keep `auth_tokens`/`password_hash` columns for dev only; production rows use `password_hash = 'supabase-managed'`.

## Consequences

- Removes a whole class of bypasses and simplifies mental model.
- Production password management (change/reset/delete) must be implemented via Supabase:
  - change password → `supabase.auth.updateUser`
  - reset → Supabase recovery link
  - delete → Supabase Admin API + local cascade
- Tests must set `AUTH_PROVIDER=local` explicitly (and stub Supabase to avoid live calls).

## Acceptance criteria

- With `AUTH_PROVIDER=supabase`, direct calls to local auth endpoints are rejected and covered by tests.
- With `AUTH_PROVIDER=local`, Supabase exchange is rejected and covered by tests.
- No environment can have both providers active.
