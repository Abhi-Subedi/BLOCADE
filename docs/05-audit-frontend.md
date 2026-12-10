# 05 — Audit: Frontend State & Session UX

Scope: Zustand persistence, Supabase browser session, hydration races, editor drafts, route gating, and demo-only UI.

## Findings summary

| ID | Severity | Finding | Location |
|----|----------|---------|----------|
| FE-001 | P1 | Full workspace persisted to `localStorage`; previous account's data can render before hydration | `stores/workspace-store.ts:1258-1290` |
| FE-002 | P1 | Editor drafts persist in `localStorage` and survive logout | `components/editor/blocera-editor.tsx:244-268,340-374` |
| FE-003 | P1 | Hydrator re-exchanges on every token refresh and races the auth page | `components/providers/workspace-hydrator.tsx:72-84` |
| FE-004 | P1 | Supabase session uses in-memory storage + `flowType: 'implicit'` | `lib/supabase/client.ts:26-34` |
| FE-005 | P2 | Duplicated preview extraction logic (client vs server) | `stores/workspace-store.ts:256-265`, `lib/server/db.ts:384-395` |
| FE-006 | P2 | Persisted state is inconsistent (invoices excluded, others included) | `stores/workspace-store.ts:1262-1289` |
| FE-007 | P2 | No route protection / middleware; guest demo data is always rendered | `app/**/page.tsx`, no `middleware.ts` |
| FE-008 | P2 | Auth page exposes a demo "Flow View" screen switcher in production | `components/auth/auth-experience.tsx:521-543` |
| FE-009 | P2 | Supabase error text is surfaced verbatim to users | `auth-experience.tsx:185,264,335,447` |
| FE-010 | P2 | Optimistic writes only toast on failure; no retry/offline queue | `stores/workspace-store.ts:269-282` |

---

## FE-001 — localStorage workspace + cross-account flash (P1)

**Evidence**
The Zustand store is persisted under `blocera-workspace-v1` and includes user, notebooks, folders, pages (full content), templates, shares, team, and payment methods. `authStatus` is not persisted and starts as `loading`, but components render from persisted collections immediately.

**Impact**
- On a shared device, the previous user's notes can appear before `/api/auth/me` resolves and overwrites them.
- Sensitive content lives unencrypted in `localStorage` indefinitely.
- Logout overwrites with starter data only if the network call succeeds; an offline logout leaves the previous account's data.

**Fix**
- Do not persist user content; persist only safe UI preferences (theme, density, sidebar, accent).
- Rehydrate content exclusively from the server.
- On logout/delete, clear the persisted store and drafts synchronously (even if the API call fails).
- Gate rendering on `authStatus !== 'loading'` (or render a skeleton), so stale data never flashes.

**Acceptance criteria**
- After logout, `localStorage` contains no user content.
- No account's data is visible during `loading`.

---

## FE-002 — Editor drafts survive logout (P1)

**Evidence**
`blocera-editor.tsx` writes `blocera-draft-<pageId>` containing the full document on every keystroke (debounced), and removes it only after a successful save. Drafts are not cleared on logout or account deletion.

**Impact**
Sensitive content remains on disk; a later session with a matching page id can restore another user's draft (IDs are random/workspace-scoped, so collision is unlikely but the retention is still a privacy issue).

**Fix**
- Namespace drafts by user/workspace and clear them on logout/delete.
- Add an expiry (e.g., 24h) and cap size.
- Consider IndexedDB with an explicit "clear local data" control in Settings.

**Acceptance criteria**
- Logout removes all drafts.
- Drafts expire and are bounded.

---

## FE-003 — Hydration churn and race (P1)

**Evidence**
`onAuthStateChange` triggers `exchangeSupabaseSession` for `SIGNED_IN`, `TOKEN_REFRESHED`, and `INITIAL_SESSION`. Each exchange creates a **new server session row**. Separately, `AuthExperience` also calls the exchange on sign-in/verification, so a single login can create multiple sessions.

**Impact**
- `sessions` grows by one row per token refresh per client (hourly), forever.
- Duplicate hydration and redundant snapshot transfers.
- Harder to reason about "current session" and revocation.

**Fix**
- Exchange only when the server has no valid session (or on `SIGNED_IN`), not on every refresh.
- Before exchanging, call `/api/auth/me`; if already authenticated for the same Supabase user, skip.
- Make `createSession` idempotent per Supabase session (store `supabase_session_id` and reuse).
- Add session pruning.

**Acceptance criteria**
- A token refresh does not create a new session row.
- One login creates at most one session.

---

## FE-004 — Implicit flow + memory storage (P1)

**Evidence**
```ts
createClient(url, key, {
  auth: {
    storage: memoryAuthStorage,   // Map, lost on reload
    flowType: 'implicit',
    detectSessionInUrl: true,
    persistSession: true,
    autoRefreshToken: true,
  },
});
```

**Impact**
- The Supabase session cannot survive a reload, so `autoRefreshToken` is effectively useless and recovery links depend on the page not reloading.
- `implicit` places tokens in the URL fragment (history/referrer exposure) and is the legacy flow.
- The app relies on the 14-day server cookie instead, silently degrading Supabase features.

**Fix**
- Use `flowType: 'pkce'`.
- Persist the session in a cookie-backed storage adapter (or adopt `@supabase/ssr` with server-set cookies), so tokens are `HttpOnly` where possible.
- If keeping server-cookie auth, don't run a second long-lived token store in the browser.

**Acceptance criteria**
- A page reload preserves the Supabase session (or the design explicitly removes browser-side sessions).
- Recovery links complete reliably.

---

## FE-005 — Duplicated preview logic (P2)

`extractPreviewText` and `slugify` are implemented separately in `stores/workspace-store.ts` and `lib/server/db.ts`. They can drift.

**Fix**
Move to a shared `lib/content.ts` imported by both (server-safe, no DOM).

---

## FE-006 — Inconsistent persistence (P2)

`partialize` excludes `invoices` and `activity` but includes `paymentMethods`, `teamMembers`, and all content. This looks accidental.

**Fix**
Persist only UI preferences as per FE-001; then the inconsistency disappears.

---

## FE-007 — No route protection (P2)

There is no `middleware.ts`. Every page is a client component that renders demo data for guests. This is acceptable for a demo/landing experience but not for a private workspace:

- `/settings`, `/billing`, `/shared` are reachable by guests.
- Mutations are blocked server-side (401), but the UI still invites them.

**Fix**
- Decide the public surface (landing, auth) and protect the workspace routes with middleware based on the session cookie.
- Or explicitly keep a read-only demo mode with a clear banner and disabled mutations.

**Acceptance criteria**
- Private routes redirect guests to `/auth` (or a documented demo).

---

## FE-008 — Demo screen switcher in production (P2)

The auth header includes a `<select>` labeled "Flow View" that jumps between Sign In, Create Account, Forgot, Reset, Verify, and all onboarding steps. This is a design-review artifact.

**Fix**
Hide behind `NODE_ENV !== 'production'` or remove.

---

## FE-009 — Raw provider errors (P2)

Supabase/network error messages are shown verbatim. They can reveal implementation details and confuse users.

**Fix**
Map known errors to friendly messages; log the raw error server-side or to telemetry.

---

## FE-010 — Sync failure handling (P2)

`syncWhenAuthenticated` ignores 401 silently and toasts other failures. There is no retry, queue, or conflict resolution.

**Fix**
- Detect 401 and force re-auth.
- Queue failed mutations with backoff, or mark the document "unsynced" in the UI.
- Add last-write-wins documentation or a version/ETag.

---

## Note: demo identity in seed data

`SEED_USER` (used for guest preview and persisted defaults) is a specific persona. Ensure production guests see an obvious demo/landing state, not a fake "signed-in" user with content they did not create.
