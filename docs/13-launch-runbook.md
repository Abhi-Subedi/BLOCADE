# 13 — Launch Runbook

Operational checklist for the first production release and every subsequent deploy. Do not launch until Phase 0–4 exit gates in [08-remediation-plan.md](08-remediation-plan.md) pass.

---

## 0. Release preconditions (blocking)

- [ ] All **P0** backlog items are `done` with regression tests.
- [ ] All **P1** items required by the launch scope are `done` (see Phase 4 exit gate).
- [ ] `tsc --noEmit`, `eslint .`, `next build`, unit/API tests, and the security suite pass in CI on the release commit.
- [ ] No secrets in git history or the image; `.env.example` has no real values.
- [ ] ADR-002 (infra/email/hosting) is confirmed and the chosen platform is provisioned.
- [ ] Rollback target (previous image + DB snapshot) is identified and tested.

## 1. Environment configuration

Verify in the production secret store (never in the repo):

- [ ] `NODE_ENV=production`
- [ ] `APP_URL` = final HTTPS origin
- [ ] `AUTH_PROVIDER=supabase`
- [ ] `AUTH_SECRET` = 48-byte random; recorded in the secret manager
- [ ] `DATABASE_PATH` points at the persistent volume
- [ ] `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- [ ] `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- [ ] `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, all four `STRIPE_PRICE_*`
- [ ] Email provider vars (`RESEND_API_KEY`/`SMTP_URL`, `EMAIL_FROM`, `EMAIL_PROVIDER`)
- [ ] **Absent:** `DEMO_MODE`, `DEMO_BILLING_MODE`, `ALLOW_DEV_TOKEN_PREVIEW`

Boot smoke test: with a missing `AUTH_SECRET` or Supabase var, the app must **fail to start** (SEC-005/SEC-006). Confirm once in staging, then set the correct values.

## 2. Supabase dashboard

- [ ] Site URL = `APP_URL`.
- [ ] Redirect allow-list includes the recovery/verification callback.
- [ ] Email confirmation and recovery templates reviewed; sender domain verified.
- [ ] Password policy matches `passwordSchema` (SEC-013).
- [ ] Leaked-password protection on (if available).
- [ ] Auth providers limited to intended methods.
- [ ] Service-role key stored only server-side; rotation procedure documented.
- [ ] A test user can sign up, confirm, sign in, recover, and delete the account end-to-end.

## 3. Stripe dashboard

- [ ] Products/Prices created for Pro/Team monthly and yearly, matching published prices (BILL-003).
- [ ] Webhook endpoint `{APP_URL}/api/billing/webhook` with the subscribed events from [11](11-environment-reference.md).
- [ ] Signing secret copied to `STRIPE_WEBHOOK_SECRET`.
- [ ] Test-mode purchase → webhook → plan upgrade verified, then replayed to confirm idempotency (BILL-004).
- [ ] Cancellation and failed payment produce the expected downgrade.
- [ ] Customer Portal configured (if shipped).
- [ ] Tax, receipts, and statement descriptor reviewed.

## 4. Data & backups

- [ ] Migrations applied to a copy of production data (staging) successfully.
- [ ] Automated backup schedule enabled; retention matches the agreed RPO.
- [ ] **Restore drill completed**: restore the latest backup into a scratch instance and verify login + content.
- [ ] `DATABASE_PATH` volume has sufficient headroom and monitoring.
- [ ] Rollback snapshot taken immediately before the release.

## 5. Deploy

1. Announce the maintenance window (if any).
2. Take the pre-deploy DB snapshot.
3. Deploy the approved image/commit.
4. Watch startup logs for config validation failures (fail fast).
5. Run the smoke tests below.
6. Keep the previous version available for instant rollback.

## 6. Post-deploy smoke tests

Run in this order; stop and roll back on any failure.

1. `GET /api/health` → `{ ok: true }` only (no user count/integration state).
2. Landing page loads over HTTPS with security headers (CSP, HSTS, `nosniff`, `frame-ancestors`, `Referrer-Policy`).
3. **Sign-up** with a fresh email → confirmation email arrives → confirm → onboarding → create a page → reload → content persists.
4. **Sign-in** with that account → `/api/auth/me` returns the workspace → token refresh does not create duplicate sessions.
5. **Sign-out** → cookie cleared → private routes redirect to `/auth` → `localStorage` contains no user content.
6. **Password recovery** → email link works → new password works → old password fails.
7. **Cross-origin exchange** (`Origin: https://evil.example`) → `403` (SEC-004).
8. **Forgot-password for a missing email** → response identical to an existing email, no token (SEC-001).
9. **Local auth endpoints** in production → `404` (SEC-002).
10. **Billing:** test-mode checkout upgrades the plan only after the webhook; demo-checkout/demo plan actions → `403/404`.
11. **Deletion:** delete the test account → Supabase identity gone → sign-in does not resurrect a workspace → all sessions revoked.
12. **Rate limit:** burst login/forgot requests → `429` with `Retry-After`.
13. **Malformed cookie** (`blocera_session=%`) → `401`, not `500`.

## 7. Monitoring & alerts (first 24h)

- [ ] Error tracking receiving events; test an intentional 500 in staging only.
- [ ] Alerts: error rate, 5xx spike, webhook failures, email failures, login-failure surge, disk/volume usage, backup job status.
- [ ] Auth audit log queryable (logins, resets, deletions, provider links).
- [ ] Dashboard for signup → activation funnel and checkout conversion.

## 8. Rollback procedure

**Trigger:** failed smoke test, elevated 5xx, auth outage, billing mischarge, or data corruption.

1. Stop traffic / enable maintenance page if auth or data is affected.
2. Redeploy the previous known-good image/commit.
3. If the release included a migration:
   - restore the pre-deploy DB snapshot, **or**
   - run the documented down-migration if it is proven reversible.
4. Keep the new environment variables only if the previous version tolerates them; otherwise revert them.
5. Verify rollback with smoke tests 1–5.
6. Preserve logs and the failed image for post-incident analysis.
7. Communicate status and expected resolution.

**Do not** roll back by deleting the database volume.

## 9. Post-launch follow-ups

- Schedule the Phase 5 items (collaboration model, Postgres migration, E2E).
- Review the first week of auth/billing logs for anomalies.
- Confirm backup retention and run the second restore drill at the agreed cadence.
- Rotate any credential that was exposed during setup.
- Update the backlog statuses and close the release checklist.

## 10. Contacts & ownership

| Area | Owner | Escalation |
|------|-------|------------|
| Application/auth | | |
| Infrastructure/DB | | |
| Billing/Stripe | | |
| Email deliverability | | |
| Security incidents | | |

Fill in before launch and store with the on-call runbook.
