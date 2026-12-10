# 04 — Audit: Data, Persistence & API

Scope: SQLite schema and access, provisioning, transactions, snapshot shape, sharing, and route-level data handling.

## Findings summary

| ID | Severity | Finding | Location |
|----|----------|---------|----------|
| DATA-001 | **P0** | Multi-row provisioning/registration is not transactional | `lib/server/db.ts:661-796`, `register/route.ts:67-137` |
| DATA-002 | P1 | Whole-workspace snapshot on every hydrate; no pagination or body limits | `lib/server/db.ts:798-1024`, `auth/me`, `workspace` |
| DATA-003 | P1 | SQLite ops: runtime pin, migrations, backups, `busy_timeout` missing | `lib/server/db.ts:92-347` |
| DATA-004 | P1 | Every account is seeded with fake team/invoices/shares and Pro | `lib/server/db.ts:412-644,759-785` |
| DATA-005 | P1 | `supabase/schema.sql` is unused by runtime and will drift | `supabase/schema.sql` |
| DATA-006 | P2 | Unguarded `JSON.parse` on stored columns can 500 | `lib/server/db.ts:850-1005` |
| DATA-007 | P2 | Short random IDs (48 bits) instead of full UUIDs | `lib/server/db.ts:697,736-737` |
| DATA-008 | P1 | Sharing/team collaboration is cosmetic (no access model) | `app/api/sharing/route.ts`, `sharing` schema |
| DATA-009 | P2 | Email uniqueness is not enforced case-insensitively at the schema level | `users.email UNIQUE` |
| DATA-010 | P2 | Username uniqueness is not enforced | `users` table |

---

## DATA-001 — Missing transactions (P0)

**Evidence**
Registration performs: insert user → insert workspace → seed notebooks/folders/pages/templates/shares/team/invoices → insert auth token → create session. Supabase provisioning performs: insert/update user → insert workspace → seed. None are wrapped in `BEGIN`/`COMMIT`.

**Impact**
A failure mid-way leaves:
- a user without a workspace (login returns 404),
- a workspace without seed content,
- an orphaned auth token,
- duplicate partial data on retry.

**Fix**
- Add a `withTransaction(db, fn)` helper and wrap every multi-statement domain operation (register, provisioning, reset, delete, bulk ops).
- Use `BEGIN IMMEDIATE` where appropriate for SQLite.
- Make provisioning idempotent.

**Acceptance criteria**
- Forced failure at any step leaves no partial rows.
- Provisioning can be safely retried.

---

## DATA-002 — Snapshot scaling and payload limits (P1)

**Evidence**
`getWorkspaceSnapshot` selects all notebooks, folders, pages (with full `content_json`), templates, shares, team, invoices, and activity, and returns it in `/api/auth/me` and `/api/workspace`. Page `content` is accepted as `z.record(z.string(), z.unknown())` with no size cap.

**Impact**
- Hydration cost grows linearly with total content; a heavy workspace can produce multi-megabyte responses on every load.
- Large JSON payloads can exhaust memory/CPU (DoS) and SQLite row sizes.
- Mobile/slow networks suffer.

**Fix**
- Split endpoints: lists/excerpts first, page content on demand (`GET /api/pages/:id`).
- Paginate pages and activity.
- Enforce content size limits (e.g., 1–2 MB per page) and request body limits.
- Consider compression and ETag.

**Acceptance criteria**
- Initial hydrate does not include full page bodies.
- Oversized content is rejected with `413`/`400`.

---

## DATA-003 — SQLite operations (P1)

**Evidence**
- `node:sqlite` requires a modern Node runtime (experimental flag on older 22.x); no `engines` field.
- Schema is created with `CREATE TABLE IF NOT EXISTS` plus ad-hoc `ALTER`; no migration versioning.
- `PRAGMA busy_timeout` is not set.
- No backup/restore procedure.
- Single file on local disk; incompatible with serverless/multi-instance.

**Impact**
- Runtime mismatch at deploy; lock errors under concurrency; no safe schema evolution; data loss risk without backups.

**Fix**
- Pin Node LTS (`engines`, `.nvmrc`) and document the `node:sqlite` requirement.
- Introduce a migration runner (`user_version` or a migrations table).
- Set `busy_timeout`, confirm `journal_mode=WAL`, `foreign_keys=ON` per connection.
- Automated backups + restore drill (RPO/RTO defined).
- Choose the persistence target per ADR-002.

**Acceptance criteria**
- Migrations run predictably and are reversible.
- Backups verified by an actual restore.
- Concurrency test shows no `SQLITE_BUSY` under expected load.

---

## DATA-004 — Seeded fake data and default Pro (P1)

**Evidence**
New Supabase users get `plan='Pro'` and `seedWorkspaceData(...)`, which inserts demo team members, invoices, payment methods, shares, and pages. The first local account also gets Pro.

**Impact**
Everyone gets a paid plan for free; fake billing records pollute reporting; users see people/cards they do not own.

**Fix**
- Production: `Free` plan, no fake billing/team/shares.
- Gate all demo seeding behind `DEMO_MODE`.
- Offer a curated starter template instead of a fake workspace.

**Acceptance criteria**
- Production signup is clean (see BILL-006).
- Demo mode is explicit and off by default.

---

## DATA-005 — Unused Supabase schema (P1)

`supabase/schema.sql` defines Postgres tables and RLS that the app does not use (runtime is SQLite). It will drift and mislead. Either:
- delete it until the Postgres migration is real, or
- make it the canonical schema once ADR-002 Option B/C is adopted, with migrations and tests.

Also note the RLS policies are owner-only; there is no membership model to support collaboration (DATA-008).

---

## DATA-006 — Unguarded JSON parsing (P2)

`JSON.parse(String(row.*_json))` is called throughout `getWorkspaceSnapshot` without a fallback. A corrupt row (or a partial write) causes a 500 for the whole workspace.

**Fix**
- Add a `parseJson(value, fallback)` helper with validation (e.g., Zod) and use it for every JSON column.
- Repair-on-read or quarantine corrupt rows with logging.

---

## DATA-007 — ID entropy (P2)

`ws-${randomUUID().slice(0,12)}` and `usr-${...slice(0,12)}` use 48 bits. Collisions are unlikely but avoidable; IDs also encode type in a way that complicates migration.

**Fix**
Use full UUIDs (or a ULID) for persistent IDs, generated server-side. Never trust client-supplied IDs without validation (already partly done with regex on some routes).

---

## DATA-008 — Collaboration is cosmetic (P1)

**Evidence**
`invite` inserts an invitation and a `shared_items` row, but there is no membership table that grants another user access to the workspace. `accept-received` attaches a `received_shares` row pointing at the **first page** of the accepting user's own workspace. `shareToken` is generated but never exposed in snapshots, so share links cannot be produced from the UI.

**Impact**
Advertised collaboration/team features do not function and could mislead users.

**Fix**
- Design a real model: `workspace_members(user_id, workspace_id, role)`, `resource_shares(resource, grantee, permission)`, and authorization checks in every route.
- Or hide/disable collaboration UI until implemented.
- Expose `shareToken` only to authorized owners and support revocation/expiry.

**Acceptance criteria**
- A shared resource is actually readable by the grantee and not by others.
- Unauthorized access is tested.

---

## DATA-009 / DATA-010 — Uniqueness (P2)

- `users.email` is `TEXT UNIQUE` (case-sensitive); the app lowercases inputs but direct writes could create `A@x.com` and `a@x.com`.
- `username` has no uniqueness constraint despite being a profile field.

**Fix**
Add `CREATE UNIQUE INDEX ... ON users(LOWER(email))` (or store normalized email) and a unique index on username if it is user-facing. Handle conflicts with a clear 409.
