# 03 — Audit: Billing & Payments

Scope: plan selection, Stripe Checkout, webhook handling, invoices, payment methods, and team management.

## Findings summary

| ID | Severity | Finding | Location |
|----|----------|---------|----------|
| BILL-001 | **P0** | `demo-checkout` grants paid plans for free even with Stripe configured | `app/api/billing/route.ts:218-311` |
| BILL-002 | **P0** | Raw card number and CVC are accepted and processed server-side (PCI) | `app/api/billing/route.ts:178-215,230-263` |
| BILL-003 | **P0** | Stripe yearly prices are 100× too low | `app/api/billing/route.ts:89-112` |
| BILL-004 | **P0** | Webhook lacks replay protection and idempotency; lifecycle incomplete | `app/api/billing/webhook/route.ts:5-96` |
| BILL-005 | P1 | Local `select-plan` allows self-upgrade when Stripe is unconfigured | `app/api/billing/route.ts:138-153` |
| BILL-006 | P1 | New accounts are seeded with fake invoices/payment methods and a Pro plan | `lib/server/db.ts:599-626,759-785` |
| BILL-007 | P2 | Brand detection, invoice formatting, and price sources are inconsistent | `billing/route.ts:188-190,265-291` |
| BILL-008 | P2 | No Stripe customer/subscription lifecycle (cancel, past_due, refund) | `billing/route.ts`, `webhook/route.ts` |

---

## BILL-001 — Demo checkout bypass (P0)

**Evidence**
`POST /api/billing` with `action: 'demo-checkout'` updates `workspaces.plan`, sets `users.plan_label`, and inserts a `Paid` invoice. This branch is reachable for any authenticated user regardless of `STRIPE_SECRET_KEY`.

**Impact**
Any user can grant themselves Pro/Team and generate fraudulent paid invoices. This is a direct revenue and data-integrity bug.

**Fix**
- Gate `demo-checkout` (and local `select-plan` persistence) behind an explicit `DEMO_BILLING_MODE=1` that must be false in production.
- In production, paid plans are only granted by verified Stripe webhooks.
- Return `403`/`404` for demo actions in production.

**Acceptance criteria**
- Production rejects all demo actions.
- Plan changes require a verified Stripe event.

---

## BILL-002 — Raw card data (P0)

**Evidence**
`add-card` and `demo-checkout` accept `cardNumber`/`cvc`, validate with `paymentCardSchema`, and derive `last4`/`brand` on the server.

**Impact**
Receiving a PAN/CVC places the server and infrastructure in PCI DSS scope (SAQ D), requiring segmentation, encryption, logging controls, and audits. Storing only `last4` does not remove that scope.

**Fix**
- Remove all raw card fields from Blocera APIs and schemas.
- Use Stripe Elements / Payment Element; the browser sends card data directly to Stripe.
- The server stores only Stripe `payment_method` IDs, brand, last4, and expiry returned by Stripe.
- Delete the demo card path.

**Acceptance criteria**
- No request body accepted by Blocera can contain a PAN or CVC.
- A grep/CI check fails if `cardNumber`/`cvc` appear in server code.

---

## BILL-003 — Stripe yearly pricing (P0)

**Evidence**
`select-plan` builds `price_data` with `unit_amount`:
- Pro yearly `1200` (= `$12.00` per year)
- Team yearly `2400` (= `$24.00` per year)

The demo/UI prices are `$144.00` and `$288.00` per year.

**Impact**
Customers would be charged far less than advertised (or the business loses ~92% of yearly revenue). This is a financial correctness bug.

**Fix**
- Replace ad-hoc `price_data` with Stripe **Price IDs** per plan/cycle.
- Store amounts server-side in cents and assert parity with the UI.
- Add a test that yearly totals equal the documented price.

**Acceptance criteria**
- Yearly checkout totals match the published prices.
- Prices are defined in one place.

---

## BILL-004 — Webhook integrity (P0)

**Evidence**
`verifyStripeSignature` checks the HMAC but:
- does not enforce a timestamp tolerance (replay window),
- does not deduplicate event IDs (duplicate delivery → duplicate invoices, repeated side effects),
- handles only `checkout.session.completed`,
- never downgrades/cancels on `customer.subscription.deleted`, `invoice.payment_failed`, or refunds.

**Impact**
Replayable events, duplicate invoices/plan writes, and plans that never expire or downgrade.

**Fix**
- Reject events whose timestamp is older than ~5 minutes.
- Persist processed `event.id` values and ignore duplicates (idempotency table).
- Handle the full subscription lifecycle; reconcile plan state from subscription status.
- Validate `livemode` and required metadata.

**Acceptance criteria**
- Replaying an event is a no-op.
- Cancellation/payment failure updates plan state.
- Tests cover duplicate and stale events.

---

## BILL-005 — Local plan self-upgrade (P1)

**Evidence**
When Stripe is not configured, `select-plan` writes the chosen plan directly.

**Impact**
Acceptable for a demo, dangerous if production ships without Stripe keys.

**Fix**
- In production, if Stripe is unconfigured, paid plans must be unavailable (only Free), and the UI must say billing is not enabled.
- Surface `demoBillingMode` clearly and gate server behavior with `DEMO_BILLING_MODE`.

**Acceptance criteria**
- Production without Stripe cannot grant paid plans.

---

## BILL-006 — Seeded fake billing data (P1)

**Evidence**
`seedWorkspaceData` inserts `SEED_INVOICES`, `SEED_PAYMENT_METHODS`, `SEED_TEAM_MEMBERS`, and shares. Supabase provisioning sets `plan = 'Pro'` for every new user.

**Impact**
- Every new user appears to have a paid plan and historical invoices.
- Fake team members and payment methods undermine trust and reporting.
- Corrupts analytics and billing reconciliation.

**Fix**
- New production accounts start on `Free` with **no** invoices/payment methods/team members.
- Keep demo seed data behind `DEMO_MODE`/dev only.
- Seed only content templates that are genuinely free starter content (if desired).

**Acceptance criteria**
- A production signup has plan `Free`, zero invoices, zero payment methods, and only the owner as a member.

---

## BILL-007 — Consistency and formatting (P2)

- Brand detection is `startsWith('5') ? Mastercard : Visa`; not reliable.
- Invoice IDs use `Date.now()` slices / random, not provider IDs.
- Amounts are stored as formatted strings (`"$288.00"`) instead of integer minor units.
- Demo and Stripe price sources diverge.

**Fix**
- Store integer minor units + currency; format at render time.
- Use Stripe invoice/payment-intent IDs for reconciliation.
- Remove client-side price math; fetch configured prices.

---

## BILL-008 — Subscription lifecycle (P2)

No handling for cancellation, dunning, refunds, proration, or customer portal. Add a Stripe Customer Portal link and handle lifecycle webhooks once BILL-004 is in place.
