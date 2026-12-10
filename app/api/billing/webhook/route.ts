import type { DatabaseSync } from 'node:sqlite';
import { NextRequest, NextResponse } from 'next/server';
import {
  ensureBillingSchema,
  getWorkspaceIdByStripeCustomer,
  hasProcessedStripeEvent,
  recordStripeEvent,
  upsertStripeCustomer,
} from '@/lib/server/billing-store';
import { appendActivity, getDb } from '@/lib/server/db';
import { getRequestId, logEvent, reportServerError } from '@/lib/server/logger';
import {
  isStripeLivemodeConsistent,
  planFromPriceId,
  verifyStripeSignature,
  type BillingCycle,
  type PaidPlan,
} from '@/lib/server/stripe';

type WorkspacePlan = 'Free' | PaidPlan;

interface StripeEventEnvelope {
  id?: unknown;
  type?: unknown;
  livemode?: unknown;
  data?: { object?: unknown };
}

interface CheckoutSessionObject {
  id?: string;
  created?: number;
  customer?: unknown;
  amount_total?: number | null;
  client_reference_id?: string | null;
  metadata?: Record<string, string> | null;
}

interface SubscriptionObject {
  id?: string;
  created?: number;
  status?: string;
  customer?: unknown;
  metadata?: Record<string, string> | null;
  items?: {
    data?: Array<{
      price?: {
        id?: string;
        recurring?: { interval?: string } | null;
      } | null;
    }>;
  };
}

interface InvoiceObject {
  id?: string;
  created?: number;
  customer?: unknown;
  amount_paid?: number;
  amount_due?: number;
  total?: number;
  metadata?: Record<string, string> | null;
  lines?: {
    data?: Array<{
      description?: string | null;
      price?: { id?: string } | null;
    }>;
  };
}

/** A malformed but well-signed event. Treated as a 400, not a processing failure. */
class WebhookPayloadError extends Error {}

function normalizePaidPlan(value: unknown): PaidPlan | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  if (normalized === 'pro') return 'Pro';
  if (normalized === 'team') return 'Team';
  return null;
}

function customerIdOf(value: unknown): string | null {
  if (typeof value === 'string' && value.length > 0) return value;
  if (value && typeof value === 'object' && 'id' in value) {
    const id = (value as { id?: unknown }).id;
    if (typeof id === 'string' && id.length > 0) return id;
  }
  return null;
}

function metadataWorkspaceId(metadata: Record<string, string> | null | undefined): string | null {
  if (!metadata) return null;
  const value = metadata.workspaceId ?? metadata.workspace_id;
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function resolveWorkspaceId(
  db: DatabaseSync,
  metadata: Record<string, string> | null | undefined,
  customerId: string | null
): string | null {
  return metadataWorkspaceId(metadata) ?? (customerId ? getWorkspaceIdByStripeCustomer(db, customerId) : null);
}

function formatUsd(amountCents: number): string {
  const safe = Number.isFinite(amountCents) ? Math.max(0, Math.trunc(amountCents)) : 0;
  return `$${(safe / 100).toFixed(2)}`;
}

function formatInvoiceDate(createdSeconds?: number): string {
  const date =
    typeof createdSeconds === 'number' && Number.isFinite(createdSeconds)
      ? new Date(createdSeconds * 1000)
      : new Date();
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function applyWorkspacePlan(
  db: DatabaseSync,
  workspaceId: string,
  plan: WorkspacePlan,
  billingCycle?: BillingCycle
): boolean {
  const res = db
    .prepare('UPDATE workspaces SET plan = ?, updated_at = ? WHERE id = ?')
    .run(plan, new Date().toISOString(), workspaceId);

  if (Number(res.changes) === 0) return false;

  if (billingCycle) {
    db.prepare('UPDATE workspaces SET billing_cycle = ? WHERE id = ?').run(
      billingCycle,
      workspaceId
    );
  }

  const owner = db.prepare('SELECT owner_id FROM workspaces WHERE id = ?').get(workspaceId);
  if (owner?.owner_id) {
    db.prepare('UPDATE users SET plan_label = ? WHERE id = ?').run(
      `${plan} Workspace`,
      String(owner.owner_id)
    );
  }
  return true;
}

function insertInvoice(
  db: DatabaseSync,
  input: {
    id: string;
    workspaceId: string;
    description: string;
    amountCents: number;
    status: 'Paid' | 'Failed';
    createdSeconds?: number;
  }
): void {
  db.prepare(
    `INSERT OR IGNORE INTO invoices (id, workspace_id, date, description, amount, status)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    input.id,
    input.workspaceId,
    formatInvoiceDate(input.createdSeconds),
    input.description,
    formatUsd(input.amountCents),
    input.status
  );
}

function handleCheckoutCompleted(db: DatabaseSync, rawObject: unknown): void {
  if (!rawObject || typeof rawObject !== 'object') {
    throw new WebhookPayloadError('Invalid checkout session payload.');
  }
  const session = rawObject as CheckoutSessionObject;
  const plan = normalizePaidPlan(session.metadata?.plan);
  const workspaceId = metadataWorkspaceId(session.metadata);

  if (!workspaceId) throw new WebhookPayloadError('Missing workspaceId in checkout metadata.');
  if (!plan) throw new WebhookPayloadError('Missing or invalid plan in checkout metadata.');

  const customerId = customerIdOf(session.customer);
  if (customerId) upsertStripeCustomer(db, workspaceId, customerId);

  if (!applyWorkspacePlan(db, workspaceId, plan)) {
    logEvent('warn', 'billing_webhook_unknown_workspace', {
      workspaceId,
      sessionId: session.id,
    });
    return;
  }

  insertInvoice(db, {
    id: session.id ? String(session.id) : `stripe-checkout-${workspaceId}-${Date.now()}`,
    workspaceId,
    description: `Blocera ${plan} Subscription`,
    amountCents: Number(session.amount_total ?? 0),
    status: 'Paid',
    createdSeconds: session.created,
  });

  appendActivity(db, workspaceId, 'Upgraded workspace to', `${plan} Plan`);
}

function handleSubscriptionUpdated(db: DatabaseSync, rawObject: unknown): void {
  if (!rawObject || typeof rawObject !== 'object') {
    throw new WebhookPayloadError('Invalid subscription payload.');
  }
  const subscription = rawObject as SubscriptionObject;
  const customerId = customerIdOf(subscription.customer);
  const workspaceId = resolveWorkspaceId(db, subscription.metadata, customerId);

  if (!workspaceId) {
    console.warn('[billing/webhook] subscription update for unknown workspace', {
      subscriptionId: subscription.id,
    });
    return;
  }
  if (customerId) upsertStripeCustomer(db, workspaceId, customerId);

  const status = typeof subscription.status === 'string' ? subscription.status : '';
  const priceId = subscription.items?.data?.[0]?.price?.id;
  const interval = subscription.items?.data?.[0]?.price?.recurring?.interval;
  const billingCycle: BillingCycle | undefined =
    interval === 'year' ? 'yearly' : interval === 'month' ? 'monthly' : undefined;

  let nextPlan: WorkspacePlan | null = null;
  if (status === 'active' || status === 'trialing') {
    // The purchased Price is authoritative; metadata is only a fallback.
    nextPlan = planFromPriceId(priceId) ?? normalizePaidPlan(subscription.metadata?.plan);
  } else if (
    status === 'canceled' ||
    status === 'unpaid' ||
    status === 'incomplete_expired'
  ) {
    nextPlan = 'Free';
  }

  // past_due / paused / incomplete keep the current plan during dunning.
  if (!nextPlan) return;

  const applied = applyWorkspacePlan(
    db,
    workspaceId,
    nextPlan,
    nextPlan === 'Free' ? undefined : billingCycle
  );
  if (!applied) {
    console.warn('[billing/webhook] subscription update for unknown workspace', {
      workspaceId,
      subscriptionId: subscription.id,
    });
    return;
  }

  appendActivity(
    db,
    workspaceId,
    nextPlan === 'Free' ? 'Moved workspace to' : 'Updated subscription to',
    `${nextPlan} Plan`
  );
}

function handleSubscriptionDeleted(db: DatabaseSync, rawObject: unknown): void {
  if (!rawObject || typeof rawObject !== 'object') {
    throw new WebhookPayloadError('Invalid subscription payload.');
  }
  const subscription = rawObject as SubscriptionObject;
  const customerId = customerIdOf(subscription.customer);
  const workspaceId = resolveWorkspaceId(db, subscription.metadata, customerId);

  if (!workspaceId) {
    console.warn('[billing/webhook] subscription deletion for unknown workspace', {
      subscriptionId: subscription.id,
    });
    return;
  }
  if (customerId) upsertStripeCustomer(db, workspaceId, customerId);

  if (!applyWorkspacePlan(db, workspaceId, 'Free')) {
    console.warn('[billing/webhook] subscription deletion for unknown workspace', {
      workspaceId,
      subscriptionId: subscription.id,
    });
    return;
  }

  appendActivity(db, workspaceId, 'Canceled subscription and moved workspace to', 'Free Plan');
}

function handleInvoicePaid(db: DatabaseSync, eventId: string, rawObject: unknown): void {
  if (!rawObject || typeof rawObject !== 'object') {
    throw new WebhookPayloadError('Invalid invoice payload.');
  }
  const invoice = rawObject as InvoiceObject;
  const customerId = customerIdOf(invoice.customer);
  const workspaceId = resolveWorkspaceId(db, invoice.metadata, customerId);

  if (!workspaceId) {
    console.warn('[billing/webhook] invoice.paid for unknown workspace', { invoiceId: invoice.id });
    return;
  }
  if (customerId) upsertStripeCustomer(db, workspaceId, customerId);

  const amount = Number(invoice.amount_paid ?? invoice.total ?? invoice.amount_due ?? 0);
  const description = invoice.lines?.data?.[0]?.description || 'Blocera Subscription';

  // Deduplicate by event id, matching the Stripe delivery that produced this invoice.
  insertInvoice(db, {
    id: `stripe-invoice-${eventId}`,
    workspaceId,
    description,
    amountCents: amount,
    status: 'Paid',
    createdSeconds: invoice.created,
  });
}

function handleInvoicePaymentFailed(
  db: DatabaseSync,
  eventId: string,
  rawObject: unknown
): void {
  if (!rawObject || typeof rawObject !== 'object') {
    throw new WebhookPayloadError('Invalid invoice payload.');
  }
  const invoice = rawObject as InvoiceObject;
  const customerId = customerIdOf(invoice.customer);
  const workspaceId = resolveWorkspaceId(db, invoice.metadata, customerId);

  if (!workspaceId) {
    console.warn('[billing/webhook] invoice.payment_failed for unknown workspace', {
      invoiceId: invoice.id,
    });
    return;
  }
  if (customerId) upsertStripeCustomer(db, workspaceId, customerId);

  const amount = Number(invoice.amount_due ?? invoice.total ?? invoice.amount_paid ?? 0);

  insertInvoice(db, {
    id: `stripe-failed-${eventId}`,
    workspaceId,
    description: `Blocera Subscription — Payment Failed (${invoice.id ?? 'unknown invoice'})`,
    amountCents: amount,
    status: 'Failed',
    createdSeconds: invoice.created,
  });
  // Downgrades are driven by customer.subscription.updated (unpaid/canceled) so
  // transient card failures keep the plan active during Stripe's retry window.
}

function handleStripeEvent(db: DatabaseSync, eventId: string, type: string, rawObject: unknown): void {
  switch (type) {
    case 'checkout.session.completed':
      handleCheckoutCompleted(db, rawObject);
      return;
    case 'customer.subscription.updated':
      handleSubscriptionUpdated(db, rawObject);
      return;
    case 'customer.subscription.deleted':
      handleSubscriptionDeleted(db, rawObject);
      return;
    case 'invoice.paid':
      handleInvoicePaid(db, eventId, rawObject);
      return;
    case 'invoice.payment_failed':
      handleInvoicePaymentFailed(db, eventId, rawObject);
      return;
    default:
      // Unknown event types are acknowledged without side effects.
      return;
  }
}

export async function POST(req: NextRequest) {
  const requestId = getRequestId(req);
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: 'STRIPE_WEBHOOK_SECRET is not configured.' },
      { status: 503 }
    );
  }

  // Read the raw body BEFORE any JSON parsing; signatures cover exact bytes.
  const rawBody = await req.text();
  const signatureHeader = req.headers.get('stripe-signature') ?? '';

  if (!verifyStripeSignature(rawBody, signatureHeader, secret)) {
    logEvent('warn', 'billing_webhook_invalid_signature', { requestId });
    return NextResponse.json({ error: 'Invalid Stripe webhook signature.' }, { status: 400 });
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 });
  }

  if (!parsed || typeof parsed !== 'object') {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 });
  }

  const event = parsed as StripeEventEnvelope;
  if (typeof event.id !== 'string' || event.id.length === 0 || typeof event.type !== 'string') {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 });
  }

  if (!isStripeLivemodeConsistent(event.livemode)) {
    return NextResponse.json(
      { error: 'Webhook livemode does not match the configured Stripe key.' },
      { status: 400 }
    );
  }

  const eventId = event.id;
  const eventType = event.type;
  const db = getDb();
  ensureBillingSchema(db);

  db.exec('BEGIN IMMEDIATE');
  try {
    if (hasProcessedStripeEvent(db, eventId)) {
      db.exec('COMMIT');
      return NextResponse.json({ received: true, duplicate: true });
    }

    handleStripeEvent(db, eventId, eventType, event.data?.object);
    recordStripeEvent(db, eventId, eventType);
    db.exec('COMMIT');
  } catch (error) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback failures; the original error is more useful.
    }

    if (error instanceof WebhookPayloadError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    reportServerError(error, {
      requestId,
      route: '/api/billing/webhook',
      eventId,
      eventType,
    });
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
