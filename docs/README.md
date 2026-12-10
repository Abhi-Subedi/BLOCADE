# Blocera — Production Readiness Documentation

This folder is the working record for taking Blocera from prototype to a production-ready release.

It contains:
- the audit of the current codebase (with file/line evidence),
- the decisions that gate implementation,
- an itemized, prioritized backlog,
- the phased execution plan and acceptance criteria,
- environment, API, and launch references.

> **Status:** Core P0/P1 remediation implemented; see [08-remediation-plan.md](08-remediation-plan.md) for remaining Phase 5 and external infrastructure items.
> **Baseline:** `main` @ `fdc289e` + working-tree change to `.env.example` (duplicate Supabase keys).

---

## 1. What was audited

The trigger for this work was the **Supabase authentication/session process** (the most recent change: commit `fdc289e supabase env`). The audit therefore covers that flow end-to-end:

1. Supabase public config resolution
2. Browser sign-up / sign-in / recovery
3. Server-side access-token verification and exchange
4. Local user/workspace provisioning on first sign-in
5. Server session cookie, signing, and CSRF
6. Client hydration and session refresh
7. Email verification and password reset
8. Change-password / account deletion lifecycle

Because auth touches everything, the audit also covers the surrounding production surface: billing/Stripe, SQLite persistence and API routes, client state persistence, build/runtime configuration, security headers, observability, and testing/CI.

## 2. Decisions locked from the product owner

| ID | Decision | Implication |
|----|----------|-------------|
| D1 | **Production authentication = Supabase. Development authentication = local SQLite.** | Local `/api/auth/register` and `/api/auth/login` must be disabled in production (or when Supabase is configured). One identity provider per environment. |
| D2 | Infrastructure/email: **"whichever seems best"** → recommendation recorded in [ADR-002](10-adr-infrastructure.md). | Final infra confirmation required before Phase 3. |

All other decisions are proposed in the ADRs and require confirmation before the corresponding phase.

## 3. Severity model

| Level | Meaning | Rule |
|-------|---------|------|
| **P0** | Security bypass, data loss, financial loss, or auth takeover | Must be fixed before any real user or real payment. |
| **P1** | Production correctness, reliability, privacy, or compliance | Must be fixed before public launch. |
| **P2** | Hardening, maintainability, scale, cleanup | Can follow launch; track and schedule. |

## 4. Document index

| File | Purpose |
|------|---------|
| [01-baseline.md](01-baseline.md) | Toolchain, gates run, exact results, runtime notes |
| [02-audit-authentication.md](02-audit-authentication.md) | Supabase auth/session audit (SEC-*) |
| [03-audit-billing.md](03-audit-billing.md) | Stripe/billing/payment audit (BILL-*) |
| [04-audit-data-api.md](04-audit-data-api.md) | SQLite, provisioning, API audit (DATA-*) |
| [05-audit-frontend.md](05-audit-frontend.md) | Zustand/localStorage/session UX audit (FE-*) |
| [06-audit-build-ops.md](06-audit-build-ops.md) | Build, config, env, observability (OPS-*) |
| [07-audit-testing.md](07-audit-testing.md) | Test coverage and CI gaps (TEST-*) |
| [08-remediation-plan.md](08-remediation-plan.md) | Phased work plan with exit criteria |
| [09-adr-auth-model.md](09-adr-auth-model.md) | ADR-001: Supabase prod / local dev |
| [10-adr-infrastructure.md](10-adr-infrastructure.md) | ADR-002: persistence, email, hosting |
| [11-environment-reference.md](11-environment-reference.md) | Required/optional env vars and validation |
| [12-api-inventory.md](12-api-inventory.md) | Every route, method, auth and CSRF expectation |
| [13-launch-runbook.md](13-launch-runbook.md) | Go-live checklist and rollback |

The single source of truth for work items is the backlog embedded in [08-remediation-plan.md](08-remediation-plan.md#backlog). Audit documents provide the evidence; the plan provides order and acceptance criteria.

## 5. How to use this documentation

1. Read [01-baseline.md](01-baseline.md) for the current verified state.
2. Read the ADRs (09, 10) and confirm decisions.
3. Work [08-remediation-plan.md](08-remediation-plan.md) phase by phase.
4. For each item: reproduce the finding, apply the fix, add a regression test, update the item status, and re-run all gates.
5. Use [13-launch-runbook.md](13-launch-runbook.md) for go-live.

## 6. Definition of production-ready (summary)

- One active auth provider per environment; no unauthenticated credential paths.
- No secret or reset/verification token ever returned by an API in production.
- Stripe is the only way to obtain a paid plan; card data never reaches Blocera servers.
- All mutating requests are CSRF-protected; all auth endpoints are rate-limited.
- Sessions survive restarts and work across instances (`AUTH_SECRET` required).
- Data is transactional, backed up, and restorable.
- Security headers present; no secrets committed; runtime pinned.
- CI runs typecheck, lint, build, unit tests, and security regression tests.
- Launch checklist signed off.
