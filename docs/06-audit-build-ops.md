# 06 — Audit: Build, Configuration, Ops & Observability

Scope: email delivery, security headers, Next config, env handling, package/toolchain hygiene, runtime constraints, logging, and backups.

## Findings summary

| ID | Severity | Finding | Location |
|----|----------|---------|----------|
| OPS-001 | P1 | Mailer never sends SMTP; reports `delivered: true` on failure | `lib/server/mailer.ts:34-73` |
| OPS-002 | P1 | No structured logging, request IDs, audit log, or error tracking | repo-wide |
| OPS-003 | P1 | No security headers; lint disabled in build; `poweredByHeader` default | `next.config.ts:4-38` |
| OPS-004 | P2 | Package metadata/deps/scripts/lockfile/tsbuildinfo/duplicate ESLint config | `package.json`, root |
| OPS-005 | P2 | `.env.example` duplicate real Supabase keys; `AUTH_SECRET` missing | `.env.example` |
| OPS-006 | P2 | README encoding/staleness/inaccuracies | `README.md` |
| OPS-007 | P1 | Runtime not pinned; install scripts skipped; native deps | `package.json`, install logs |
| OPS-008 | P1 | No backup/restore or DR procedure | infra |
| OPS-009 | P2 | Dead dependencies (`@google/genai`, `firebase-tools`) | `package.json` |
| OPS-010 | P2 | Unused image remote pattern / questionable transpile config | `next.config.ts:14-27` |

---

## OPS-001 — Email delivery is not implemented (P1)

**Evidence**
`dispatchTransactionalEmail`:
- If `SMTP_URL` is empty → returns `{ delivered: false, mode: 'preview', previewToken }` (SEC-001).
- If `SMTP_URL` starts with `https://` → POSTs JSON to it; on failure it **falls through** and still returns `{ delivered: true, mode: 'smtp' }`.
- If `SMTP_URL` is any other scheme (the documented `smtp://...`) → it does nothing and returns `{ delivered: true, mode: 'smtp' }`.

**Impact**
- With `smtp://`, no email is ever sent, yet the app claims success and withholds the preview token → verification/reset impossible.
- With an HTTPS endpoint, failures are silently reported as delivered.
- No retries, timeouts, or logs.

**Fix**
- Implement a proper adapter around a transactional provider (Resend/Postmark/SES) or Supabase Auth emails.
- Return `delivered: false` (and a typed error) on any non-2xx/network failure.
- Add timeouts, retries with backoff, and logging/metrics.
- Never claim delivery without provider acceptance.
- Update `.env.example` to the chosen provider's variables.

**Acceptance criteria**
- Failure paths return `delivered: false` and are logged.
- A real send is verified in staging.

---

## OPS-002 — Observability (P1)

**Evidence**
Only `app/error.tsx` logs to `console.error`. No request IDs, no structured logs, no auth audit trail, no error tracking (Sentry/etc.), no metrics.

**Impact**
Incidents (failed logins, reset abuse, webhook failures, 500s) are invisible in production.

**Fix**
- Request-scoped ID and structured JSON logs (auth events, billing events, errors).
- Error tracking (Sentry) with PII scrubbing.
- Auth audit log table/stream (login success/failure, reset requested, account deleted, provider linked).
- Uptime and error-rate alerts.

**Acceptance criteria**
- Auth and billing events are queryable.
- Errors surface in a dashboard with context.

---

## OPS-003 — Security headers and build config (P1)

**Evidence**
`next.config.ts`:
- no `headers()` (no CSP, HSTS, `X-Content-Type-Options`, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy`)
- `eslint.ignoreDuringBuilds: true`
- `poweredByHeader` default (true)
- `images.remotePatterns` includes `picsum.photos`
- `transpilePackages: ['motion']`
- custom `webpack` HMR-disable branch

**Impact**
Missing browser hardening; lint can regress silently; information disclosure.

**Fix**
- Add a `headers()` block (or middleware) with a strict CSP (nonce/hash if needed), HSTS, `nosniff`, `SAMEORIGIN`/`DENY`, `strict-origin-when-cross-origin`, and a minimal Permissions Policy.
- Set `poweredByHeader: false`.
- Set `eslint.ignoreDuringBuilds: false` once CI lint passes (keep local override if needed).
- Remove unused remote pattern and verify `transpilePackages`.
- Scope the HMR-disable branch strictly to the AI Studio environment.

**Acceptance criteria**
- Security headers present on all responses (verified by test).
- Build fails on lint errors.

---

## OPS-004 — Package/toolchain hygiene (P2)

- `"name": "ai-studio-applet"` (should be `blocera`).
- `next@^15.4.9` but `eslint-config-next@16.0.8` (major mismatch).
- No `engines` field, no `.nvmrc`/`.node-version`.
- No `test` script; tests require Bun (`bun:test`).
- `"clean": "next clean"` is not a valid Next command.
- `tsconfig.tsbuildinfo` is committed.
- Both `.eslintrc.json` (legacy) and `eslint.config.mjs` (flat) exist.
- `bun.lock` committed while the README says `npm install`.
- Unused `@google/genai`, `firebase-tools`.

**Fix**
- Rename package; align `eslint-config-next` with Next major.
- Add `engines` (`>=22.5`/LTS) and a version file.
- Pick one package manager and one lockfile; add `packageManager`.
- Add `test` script; migrate to Vitest or add Bun to the toolchain.
- Remove `next clean`, commit `tsconfig.tsbuildinfo` to `.gitignore`.
- Delete `.eslintrc.json` and keep the flat config.
- Remove unused deps or implement the feature they were added for.

---

## OPS-005 — Environment example (P2)

`.env.example` currently:
- contains a real Supabase project URL and publishable key,
- then duplicates `NEXT_PUBLIC_SUPABASE_URL` / `..._PUBLISHABLE_KEY` with empty values,
- omits `AUTH_SECRET` (and any provider/service-role key),
- uses `MY_*` placeholders that the code special-cases.

**Fix**
- One blank entry per variable with a comment and validation notes.
- Add `AUTH_PROVIDER`, `AUTH_SECRET`, `SUPABASE_SERVICE_ROLE_KEY` (server-only), `DEMO_MODE`, email provider vars, `STRIPE_PRICE_*`.
- See [11-environment-reference.md](11-environment-reference.md).

---

## OPS-006 — README (P2)

The README is encoded with a BOM/UTF-16 artifacts, ends with a stray `# BLOCADE`, claims SQLite-only, and documents `bun test`/`npm run build` inconsistently.

**Fix**
- Rewrite as UTF-8, link to `docs/`, correct the stack (Supabase prod / SQLite dev), and list verified commands.

---

## OPS-007 — Runtime and native modules (P1)

`npm install` reported:
- `EBADENGINE` for `superstatic@10` (transitive via firebase-tools) on Node 26,
- install scripts **not run** for `@tailwindcss/oxide`, `re2`, `protobufjs`, `@google/genai`.

**Impact**
Builds can differ across machines; native Tailwind/re2 modules may be missing in locked-down CI.

**Fix**
- Standardize on a supported Node LTS (22 or 24) everywhere.
- Remove `firebase-tools` if unused.
- Configure allowed install scripts or use prebuilt binaries.
- Add a clean-room CI install to catch this.

---

## OPS-008 — Backup / DR (P1)

No backup or restore procedure exists for the SQLite file (or future Postgres). Define:
- automated snapshots (at least daily) with retention,
- restore drill and documented RTO/RPO,
- off-host storage and encryption.

---

## OPS-009 — Dead dependencies (P2)

`@google/genai` is never imported; `metadata.json` claims a Gemini server capability that does not exist. `firebase-tools` is unused and pulls engine-incompatible transitive packages.

**Fix**
Remove, or implement and document the AI feature with proper key handling.

---

## OPS-010 — Next config cleanup (P2)

Remove `picsum.photos` unless used; verify `transpilePackages: ['motion']`; consider `outputFileTracing` and image formats. Keep `serverExternalPackages: ['node:sqlite']` if required by the chosen runtime.
