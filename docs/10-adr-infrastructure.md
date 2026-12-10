# ADR-002 — Persistence, Email, and Hosting

- **Status:** Proposed — recommendation; final selection required before Phase 3
- **Date:** 2026-12-08

## Context

Current runtime characteristics:

- Data lives in **SQLite via `node:sqlite`** (`lib/server/db.ts`), WAL mode, single file at `DATABASE_PATH`.
- Auth in production will be **Supabase** (ADR-001).
- Email is documented as `SMTP_URL` but the implementation never speaks SMTP (OPS-001).
- Deployment target is a Next.js `output: 'standalone'` build.
- The product wants "whichever seems best" for persistence/email/hosting.

SQLite-on-a-single-disk is viable for a single-instance launch but is incompatible with serverless/multi-instance and has no built-in backup/HA. The app also lacks migrations and transactions for multi-row writes (DATA-001/DATA-003).

## Options

### Option A — Fastest safe launch (single container + persistent disk)

- Host: Fly.io / Render / Railway (any container host with a persistent volume).
- DB: SQLite WAL on the mounted volume; `DATABASE_PATH` points at the volume.
- Email: managed provider over HTTPS (Resend) or SMTP (Postmark/SES).
- Pros: smallest code change; works with existing `lib/server/db.ts`.
- Cons: single instance; no HA; volume snapshots required; migration later.

### Option B — Recommended target (Supabase Postgres + Supabase Auth)

- Host: Vercel (or any Node host).
- DB: Supabase Postgres (`public.*` tables in `supabase/schema.sql`, expanded with RLS and a real member model).
- Auth: Supabase (already decided).
- Email: Supabase Auth emails for identity + Resend/Postmark for product email.
- Pros: managed backups/HA, RLS, matches the auth provider, no disk.
- Cons: requires a data-access refactor (see below); larger change.

### Option C — Hybrid

- SQLite for dev/test (keep as-is), Postgres for production behind a repository interface.
- Best long-term ergonomics but requires building the abstraction first.

## Recommendation

**Adopt Option C, delivered in two steps:**

1. **Now (launch):** Option A to get a safe, single-instance production release quickly.
   - Persistent volume, `AUTH_SECRET`, managed email, backups, pinned Node LTS (22/24).
2. **Scale milestone:** Option B/C — introduce `lib/server/repositories/*` interfaces with a SQLite adapter and a Postgres adapter, then move production to Supabase Postgres.

This honors "SQLite for dev, Supabase for production": dev stays SQLite; production identity is Supabase today, and production data converges on Supabase Postgres as the scale target.

## Email decision

- Do not implement raw SMTP in-process. Use a transactional API:
  - **Resend** (simple HTTP API) or **Postmark** (deliverability) — either is fine.
  - Supabase handles auth verification/recovery email if email templates are configured there.
- The app should call a small `sendEmail()` adapter, retry transient failures, log outcomes, and never report `delivered: true` unless the provider accepted the message.

## Decision matrix

| Criterion | A (SQLite + volume) | B/C (Supabase Postgres) |
|-----------|---------------------|--------------------------|
| Time to launch | Fast | Slower |
| Ops burden | Medium (volume/backups) | Low (managed) |
| Multi-instance | No | Yes |
| Matches Supabase auth | Partial | Full |
| Migration effort | None | High (data access refactor) |

## Open questions to confirm before Phase 3

1. Expected users / traffic at launch (single instance acceptable?).
2. Hosting platform preference (Fly/Render/Railway/Vercel).
3. Transactional email provider and sender domain.
4. Backup retention target (RPO/RTO).
