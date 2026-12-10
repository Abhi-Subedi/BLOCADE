# 11 — Environment Reference

All server configuration is read from `process.env` at runtime. `NEXT_PUBLIC_*` values are inlined into the browser bundle at build time, so they must be present **at build time** and must never contain secrets.

Legend: **Required** = boot must fail without it · **Conditional** = required when the named feature is on · **Optional** = safe default exists.

> This document describes the **target** state after Phase 0–3. Where a variable is not yet read by code, it is marked **(new)**.

---

## Core

| Variable | Req. | Default | Purpose | Validation / notes |
|----------|------|---------|---------|--------------------|
| `NODE_ENV` | auto | — | Runtime mode | `production` enables strict validation |
| `APP_URL` | prod | — | Public origin for links, redirects, Stripe callbacks, emails | Absolute `https://` URL, no trailing slash. `MY_APP_URL` is treated as unset today — remove that special case. |
| `DATABASE_PATH` | dev | `.data/blocera.sqlite` | SQLite file | Must be on a persistent volume in production; directory must be writable |
| `AUTH_SECRET` | **prod** | ephemeral random | HMAC key for session cookies | ≥32 random bytes; `openssl rand -base64 48`; rotating it logs everyone out |
| `AUTH_SECRET_PREVIOUS` | opt **(new)** | — | Rotation grace window | Verified after the primary secret |
| `AUTH_PROVIDER` | **prod** **(new)** | `local` | `supabase` \| `local` | Required explicitly in production; the two modes are mutually exclusive |

**Boot rules (target):**
- `AUTH_PROVIDER=supabase` → require `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `AUTH_SECRET`.
- `AUTH_PROVIDER=local` → no Supabase calls; local auth routes enabled.
- Production must never start with both providers configured.

---

## Supabase

| Variable | Req. | Exposure | Purpose | Notes |
|----------|------|----------|---------|-------|
| `NEXT_PUBLIC_SUPABASE_URL` | conditional | browser | Project URL | `https://<ref>.supabase.co`; no fallback to a committed project (SEC-006) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | conditional | browser | Client key | Public by design; still must come from env, not a committed JSON file |
| `SUPABASE_SERVICE_ROLE_KEY` | conditional **(new)** | **server only** | Admin API: delete users, revoke sessions, manage identities | Never prefix with `NEXT_PUBLIC_`; never log; rotate on exposure |

**Dashboard settings to configure:**
- Site URL = `APP_URL`.
- Redirect allow-list = `APP_URL/auth/callback` (or the actual recovery/verification route).
- Email templates for confirm/recovery; sender domain authenticated (SPF/DKIM/DMARC).
- Auth providers limited to the ones the product supports (email/password; OAuth only if intended).
- Leaked-password protection / minimum password length aligned with `passwordSchema`.

---

## Billing (Stripe)

| Variable | Req. | Purpose | Notes |
|----------|------|---------|-------|
| `STRIPE_SECRET_KEY` | conditional | Server API key | `sk_live_…` / `sk_test_…`; empty = billing disabled in production (Free only) |
| `STRIPE_WEBHOOK_SECRET` | conditional | Webhook signature verification | `whsec_…`; must match the endpoint in the Stripe dashboard |
| `STRIPE_PRICE_PRO_MONTH` | conditional **(new)** | Stripe Price ID | Amount/currency defined in Stripe, not in code |
| `STRIPE_PRICE_PRO_YEAR` | conditional **(new)** | Stripe Price ID | Must equal the published yearly price (BILL-003) |
| `STRIPE_PRICE_TEAM_MONTH` | conditional **(new)** | Stripe Price ID | |
| `STRIPE_PRICE_TEAM_YEAR` | conditional **(new)** | Stripe Price ID | |
| `DEMO_BILLING_MODE` | opt **(new)** | Enables demo checkout/self-upgrade | Must be unset/false in production; default false |
| `DEMO_MODE` | opt **(new)** | Seeds demo content/team/invoices | Must be false in production |

**Webhook endpoint:** `POST {APP_URL}/api/billing/webhook`. Subscribe to `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`, `invoice.payment_failed`, and refund events once BILL-004 lands.

---

## Email

Two viable providers; pick one and implement the adapter (OPS-001).

### Option 1 — Resend (HTTP API, recommended)

| Variable | Req. | Purpose |
|----------|------|---------|
| `RESEND_API_KEY` | conditional **(new)** | API key |
| `EMAIL_FROM` | conditional **(new)** | Verified sender, e.g. `Blocera <no-reply@blocera.app>` |
| `EMAIL_REPLY_TO` | opt **(new)** | Support address |

### Option 2 — SMTP relay (Postmark/SES/etc.)

| Variable | Req. | Purpose |
|----------|------|---------|
| `SMTP_URL` | conditional | Full connection string — **must be a real SMTP implementation**, not the current fake adapter |
| `EMAIL_FROM` | conditional | Sender address |

### Shared

| Variable | Req. | Purpose |
|----------|------|---------|
| `EMAIL_PROVIDER` | conditional **(new)** | `resend` \| `smtp`; explicit selection beats URL sniffing |
| `ALLOW_DEV_TOKEN_PREVIEW` | dev only **(new)** | `1` allows `previewToken` in non-production; ignored in production (SEC-001) |

If Supabase Auth sends verification/recovery mail, product email (invites, receipts) still needs one of the above.

---

## Development / diagnostics

| Variable | Req. | Purpose | Notes |
|----------|------|---------|-------|
| `DISABLE_HMR` | opt | Disables webpack HMR | Scope to the AI Studio environment only |
| `GEMINI_API_KEY` | unused | Legacy placeholder | Remove unless the AI feature is implemented (OPS-009) |
| `LOG_LEVEL` | opt **(new)** | `debug`\|`info`\|`warn`\|`error` | Structured logging |
| `SENTRY_DSN` | opt **(new)** | Error tracking | Server and browser DSNs as applicable |

---

## Local development (`.env.local`)

```dotenv
APP_URL=http://localhost:3000
DATABASE_PATH=.data/blocera.sqlite
AUTH_SECRET=replace-with-openssl-rand-base64-48
AUTH_PROVIDER=local
DEMO_MODE=1
DEMO_BILLING_MODE=1
ALLOW_DEV_TOKEN_PREVIEW=1
```

Local mode must not require any Supabase or Stripe variable.

## Production (Supabase mode)

```dotenv
NODE_ENV=production
APP_URL=https://app.example.com
DATABASE_PATH=/data/blocera.sqlite
AUTH_SECRET=<48-byte random>
AUTH_PROVIDER=supabase
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
SUPABASE_SERVICE_ROLE_KEY=<service role key>
STRIPE_SECRET_KEY=<sk_live_...>
STRIPE_WEBHOOK_SECRET=<whsec_...>
STRIPE_PRICE_PRO_MONTH=<price_...>
STRIPE_PRICE_PRO_YEAR=<price_...>
STRIPE_PRICE_TEAM_MONTH=<price_...>
STRIPE_PRICE_TEAM_YEAR=<price_...>
RESEND_API_KEY=<re_...>
EMAIL_FROM=Blocera <no-reply@example.com>
EMAIL_PROVIDER=resend
```

`DEMO_MODE`, `DEMO_BILLING_MODE`, and `ALLOW_DEV_TOKEN_PREVIEW` must be absent.

---

## Secret handling

- `.env*` files are git-ignored; `.env.example` contains **no real values**.
- Production secrets live in the platform's secret store, never in the image.
- `SUPABASE_SERVICE_ROLE_KEY` and `STRIPE_SECRET_KEY` are server-only; rotate immediately if they appear in client bundles or logs.
- The currently committed Supabase publishable key is public by design; treat the project ref as non-secret but remove the hardcoded fallback anyway (SEC-006).

## Configuration matrix

| Capability | local | supabase |
|------------|-------|----------|
| `/api/auth/login|register|forgot|reset|verify` | enabled | `404` |
| `/api/auth/supabase-session` | `404` | enabled |
| Supabase browser client | not created | created |
| Stripe checkout | demo only if `DEMO_BILLING_MODE=1` | real, requires keys |
| Email | preview (dev) or configured provider | Supabase auth mail + provider |
