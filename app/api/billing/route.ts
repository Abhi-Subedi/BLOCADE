import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireAuth } from '@/lib/server/auth';
import { getStripeCustomerId } from '@/lib/server/billing-store';
import { appendActivity, withTransaction } from '@/lib/server/db';
import { isDemoBillingMode } from '@/lib/server/env';
import { logEvent } from '@/lib/server/logger';
import {
  createStripeCheckoutSession,
  createStripePortalSession,
  getStripePriceId,
  isStripeConfigured,
  type BillingCycle,
  type PaidPlan,
} from '@/lib/server/stripe';

/** Server-side demo invoice prices (cents) — display only, never used for Stripe. */
const DEMO_PRICE_CENTS: Record<PaidPlan, Record<BillingCycle, number>> = {
  Pro: { monthly: 1500, yearly: 14400 },
  Team: { monthly: 2900, yearly: 28800 },
};

const billingPostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('select-plan'),
    plan: z.enum(['Free', 'Pro', 'Team']),
    billingCycle: z.enum(['monthly', 'yearly']).optional(),
  }),
  z.object({
    action: z.literal('invite-member'),
    email: z.string().trim().email('Please enter a valid teammate email.'),
    role: z.enum(['Admin', 'Editor', 'Commenter', 'Viewer']),
  }),
  z.object({
    action: z.literal('demo-checkout'),
    plan: z.enum(['Pro', 'Team']),
    billingCycle: z.enum(['monthly', 'yearly']),
    // Only an existing, tokenized payment-method id may be referenced. No PAN/CVC.
    paymentMethodId: z.string().min(1).optional(),
  }),
  z.object({
    action: z.literal('create-portal-session'),
  }),
]);

const billingPatchSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('set-cycle'),
    billingCycle: z.enum(['monthly', 'yearly']),
  }),
  z.object({
    action: z.literal('update-member-role'),
    id: z.string().min(1),
    role: z.enum(['Owner', 'Admin', 'Editor', 'Commenter', 'Viewer']),
  }),
  z.object({
    action: z.literal('set-default-card'),
    id: z.string().min(1),
  }),
]);

const billingDeleteSchema = z.object({
  kind: z.enum(['member', 'card']),
  id: z.string().min(1),
});

interface PaymentMethodView {
  id: string;
  brand: string;
  last4: string;
  expiry: string;
  isDefault: boolean;
  cardholder: string;
}

function formatUsd(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.max(0, Math.trunc(cents)) : 0;
  return `$${(safe / 100).toFixed(2)}`;
}

function resolveBaseUrl(req: NextRequest): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && configured !== 'MY_APP_URL') return configured.replace(/\/+$/, '');
  const origin = req.headers.get('origin');
  if (origin) return origin.replace(/\/+$/, '');
  return 'http://localhost:3000';
}

function toPaymentMethodView(row: Record<string, unknown>): PaymentMethodView {
  return {
    id: String(row.id),
    brand: String(row.brand),
    last4: String(row.last4),
    expiry: String(row.expiry),
    isDefault: Number(row.is_default) === 1,
    cardholder: String(row.cardholder),
  };
}

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const rawAction =
    typeof body === 'object' && body !== null && 'action' in body
      ? (body as { action?: unknown }).action
      : undefined;

  // Raw card data is no longer accepted anywhere. Existing clients get a clear signal.
  if (rawAction === 'add-card') {
    return NextResponse.json(
      { error: 'Raw card data is not accepted. Use Stripe Elements to collect card details.' },
      { status: 410 }
    );
  }

  const parsed = billingPostSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid billing action.' },
      { status: 400 }
    );
  }

  const { db, userId, workspaceId } = auth.ctx;
  const data = parsed.data;
  const demoBilling = isDemoBillingMode();

  if (data.action === 'select-plan') {
    if (data.plan === 'Free') {
      // Safe downgrade is always allowed, even without Stripe.
      db.prepare('UPDATE workspaces SET plan = ?, updated_at = ? WHERE id = ?').run(
        'Free',
        new Date().toISOString(),
        workspaceId
      );
      db.prepare('UPDATE users SET plan_label = ? WHERE id = ?').run('Free Workspace', userId);
      return NextResponse.json({ ok: true, mode: 'local', plan: 'Free' });
    }

    const plan: PaidPlan = data.plan;
    const billingCycle: BillingCycle = data.billingCycle ?? 'monthly';

    if (isStripeConfigured()) {
      const priceId = getStripePriceId(plan, billingCycle);
      if (!priceId) {
        return NextResponse.json(
          { error: 'Billing price is not configured for this plan.' },
          { status: 503 }
        );
      }

      const result = await createStripeCheckoutSession({
        workspaceId,
        plan,
        billingCycle,
        priceId,
        baseUrl: resolveBaseUrl(req),
      });

      if (!result.ok || !result.data) {
        logEvent('warn', 'stripe_checkout_session_failed', {
          workspaceId,
          status: result.status,
        });
        return NextResponse.json(
          { error: result.error || 'Unable to initiate Stripe Checkout session.' },
          { status: result.status }
        );
      }

      return NextResponse.json({
        ok: true,
        mode: 'stripe-checkout',
        checkoutUrl: result.data.url,
      });
    }

    // Local plan persistence is a demo-only convenience.
    if (demoBilling) {
      db.prepare('UPDATE workspaces SET plan = ?, updated_at = ? WHERE id = ?').run(
        plan,
        new Date().toISOString(),
        workspaceId
      );
      db.prepare('UPDATE users SET plan_label = ? WHERE id = ?').run(`${plan} Workspace`, userId);
      return NextResponse.json({ ok: true, mode: 'local', plan });
    }

    return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 });
  }

  if (data.action === 'invite-member') {
    // Cosmetic invitation only: it must never grant workspace access.
    const email = data.email.trim().toLowerCase();
    const id = `tm-${crypto.randomUUID().slice(0, 10)}`;
    const name = email.split('@')[0] || 'Teammate';
    db.prepare(
      'INSERT INTO team_members (id, workspace_id, name, email, role, status) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, workspaceId, name, email, data.role, 'Pending');

    return NextResponse.json(
      {
        ok: true,
        member: {
          id,
          name,
          email,
          role: data.role,
          status: 'Pending',
        },
      },
      { status: 201 }
    );
  }

  if (data.action === 'demo-checkout') {
    if (!demoBilling) {
      return NextResponse.json({ error: 'Not found.' }, { status: 404 });
    }

    const plan: PaidPlan = data.plan;
    const billingCycle: BillingCycle = data.billingCycle;

    // Optionally reference an existing stored payment method; never create one from card data.
    let savedMethod: PaymentMethodView | undefined;
    const paymentMethodId = data.paymentMethodId;
    if (paymentMethodId) {
      const row = db
        .prepare(
          'SELECT id, brand, last4, expiry, is_default, cardholder FROM payment_methods WHERE id = ? AND workspace_id = ?'
        )
        .get(paymentMethodId, workspaceId);

      if (!row) {
        return NextResponse.json({ error: 'Payment method not found.' }, { status: 400 });
      }

      withTransaction(db, () => {
        db.prepare('UPDATE payment_methods SET is_default = 0 WHERE workspace_id = ?').run(
          workspaceId
        );
        db.prepare(
          'UPDATE payment_methods SET is_default = 1 WHERE id = ? AND workspace_id = ?'
        ).run(paymentMethodId, workspaceId);
      });

      savedMethod = { ...toPaymentMethodView(row), isDefault: true };
    }

    const amountLabel = formatUsd(DEMO_PRICE_CENTS[plan][billingCycle]);
    const dateLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const invoiceId = `INV-DEMO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const invoiceDesc = `Blocera ${plan} Plan (${billingCycle} · Demo Checkout)`;

    withTransaction(db, () => {
      db.prepare('UPDATE workspaces SET plan = ?, billing_cycle = ?, updated_at = ? WHERE id = ?').run(
        plan,
        billingCycle,
        new Date().toISOString(),
        workspaceId
      );
      db.prepare('UPDATE users SET plan_label = ? WHERE id = ?').run(`${plan} Workspace`, userId);
      db.prepare(
        'INSERT INTO invoices (id, workspace_id, date, description, amount, status) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(invoiceId, workspaceId, dateLabel, invoiceDesc, amountLabel, 'Paid');
    });

    appendActivity(db, workspaceId, 'Completed demo billing upgrade to', `${plan} Plan`);

    return NextResponse.json(
      {
        ok: true,
        mode: 'demo-checkout',
        plan,
        billingCycle,
        paymentMethod: savedMethod,
        invoice: {
          id: invoiceId,
          date: dateLabel,
          description: invoiceDesc,
          amount: amountLabel,
          status: 'Paid',
        },
      },
      { status: 201 }
    );
  }

  if (data.action === 'create-portal-session') {
    if (!isStripeConfigured()) {
      return NextResponse.json({ error: 'Billing is not configured.' }, { status: 503 });
    }

    const customerId = getStripeCustomerId(db, workspaceId);
    if (!customerId) {
      return NextResponse.json(
        { error: 'No Stripe customer is associated with this workspace yet.' },
        { status: 400 }
      );
    }

    const result = await createStripePortalSession({
      customerId,
      returnUrl: `${resolveBaseUrl(req)}/billing`,
    });

    if (!result.ok || !result.data) {
      logEvent('warn', 'stripe_portal_session_failed', {
        workspaceId,
        status: result.status,
      });
      return NextResponse.json(
        { error: result.error || 'Unable to open the Stripe billing portal.' },
        { status: result.status }
      );
    }

    return NextResponse.json({
      ok: true,
      mode: 'stripe-portal',
      portalUrl: result.data.url,
    });
  }

  return NextResponse.json({ error: 'Unsupported billing action.' }, { status: 400 });
}

export async function PATCH(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = billingPatchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid billing update.' }, { status: 400 });
  }

  const { db, workspaceId } = auth.ctx;
  const data = parsed.data;

  if (data.action === 'set-cycle') {
    db.prepare('UPDATE workspaces SET billing_cycle = ?, updated_at = ? WHERE id = ?').run(
      data.billingCycle,
      new Date().toISOString(),
      workspaceId
    );
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'update-member-role') {
    const member = db
      .prepare('SELECT role FROM team_members WHERE id = ? AND workspace_id = ?')
      .get(data.id, workspaceId);

    if (!member) {
      return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
    }
    if (String(member.role) === 'Owner') {
      return NextResponse.json(
        { error: 'The workspace owner cannot be modified.' },
        { status: 400 }
      );
    }
    if (data.role === 'Owner') {
      return NextResponse.json(
        { error: 'Ownership cannot be assigned through this action.' },
        { status: 400 }
      );
    }

    const res = db
      .prepare('UPDATE team_members SET role = ? WHERE id = ? AND workspace_id = ?')
      .run(data.role, data.id, workspaceId);

    if (Number(res.changes) === 0) {
      return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'set-default-card') {
    const row = db
      .prepare('SELECT id FROM payment_methods WHERE id = ? AND workspace_id = ?')
      .get(data.id, workspaceId);

    if (!row) {
      return NextResponse.json({ error: 'Payment method not found.' }, { status: 404 });
    }

    withTransaction(db, () => {
      db.prepare('UPDATE payment_methods SET is_default = 0 WHERE workspace_id = ?').run(
        workspaceId
      );
      db.prepare(
        'UPDATE payment_methods SET is_default = 1 WHERE id = ? AND workspace_id = ?'
      ).run(data.id, workspaceId);
    });

    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: 'Unsupported billing patch.' }, { status: 400 });
}

export async function DELETE(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const parsed = billingDeleteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid delete request.' }, { status: 400 });
  }

  const { db, workspaceId } = auth.ctx;

  if (parsed.data.kind === 'member') {
    const member = db
      .prepare('SELECT role FROM team_members WHERE id = ? AND workspace_id = ?')
      .get(parsed.data.id, workspaceId);

    if (!member) {
      return NextResponse.json({ error: 'Member not found.' }, { status: 404 });
    }
    if (String(member.role) === 'Owner') {
      return NextResponse.json(
        { error: 'The workspace owner cannot be removed.' },
        { status: 400 }
      );
    }

    db.prepare('DELETE FROM team_members WHERE id = ? AND workspace_id = ?').run(
      parsed.data.id,
      workspaceId
    );
    return NextResponse.json({ ok: true });
  }

  const card = db
    .prepare('SELECT id, is_default FROM payment_methods WHERE id = ? AND workspace_id = ?')
    .get(parsed.data.id, workspaceId);

  if (!card) {
    return NextResponse.json({ error: 'Payment method not found.' }, { status: 404 });
  }

  withTransaction(db, () => {
    db.prepare('DELETE FROM payment_methods WHERE id = ? AND workspace_id = ?').run(
      parsed.data.id,
      workspaceId
    );
    if (Number(card.is_default) === 1) {
      const remaining = db
        .prepare('SELECT id FROM payment_methods WHERE workspace_id = ? ORDER BY rowid ASC LIMIT 1')
        .get(workspaceId);
      if (remaining) {
        db.prepare(
          'UPDATE payment_methods SET is_default = 1 WHERE id = ? AND workspace_id = ?'
        ).run(String(remaining.id), workspaceId);
      }
    }
  });

  return NextResponse.json({ ok: true });
}
