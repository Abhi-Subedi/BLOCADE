import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { paymentCardSchema } from '@/lib/validations';
import { requireAuth } from '@/lib/server/auth';
import { appendActivity } from '@/lib/server/db';
import { getLaunchCapabilities } from '@/lib/server/mailer';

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
    action: z.literal('add-card'),
    cardholder: z.string().trim().min(2),
    cardNumber: z.string().trim(),
    expiry: z.string().trim(),
    cvc: z.string().trim(),
  }),
  z.object({
    action: z.literal('demo-checkout'),
    plan: z.enum(['Pro', 'Team']),
    billingCycle: z.enum(['monthly', 'yearly']),
    paymentMethodId: z.string().optional(),
    cardholder: z.string().trim().optional(),
    cardNumber: z.string().trim().optional(),
    expiry: z.string().trim().optional(),
    cvc: z.string().trim().optional(),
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

export async function POST(req: NextRequest) {
  const auth = requireAuth(req);
  if (!auth.ok) return auth.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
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

  if (data.action === 'select-plan') {
    const { stripeConfigured, appUrl } = getLaunchCapabilities();

    // If STRIPE_SECRET_KEY is configured and user selects a paid tier, create a live Stripe Checkout Session
    if (stripeConfigured && data.plan !== 'Free') {
      const secret = process.env.STRIPE_SECRET_KEY!.trim();
      const cycle = data.billingCycle ?? 'monthly';
      const unitAmount =
        data.plan === 'Pro'
          ? cycle === 'yearly'
            ? 1200
            : 1500
          : cycle === 'yearly'
            ? 2400
            : 2900;

      const baseUrl =
        appUrl || req.headers.get('origin') || 'http://localhost:3000';

      const params = new URLSearchParams();
      params.set('mode', 'subscription');
      params.set('success_url', `${baseUrl}/billing?checkout=success&plan=${data.plan}`);
      params.set('cancel_url', `${baseUrl}/billing?checkout=cancelled`);
      params.set('client_reference_id', workspaceId);
      params.set('metadata[workspaceId]', workspaceId);
      params.set('metadata[plan]', data.plan);
      params.set('line_items[0][quantity]', '1');
      params.set('line_items[0][price_data][currency]', 'usd');
      params.set('line_items[0][price_data][unit_amount]', String(unitAmount));
      params.set('line_items[0][price_data][recurring][interval]', cycle === 'yearly' ? 'year' : 'month');
      params.set('line_items[0][price_data][product_data][name]', `Blocera ${data.plan} Plan`);

      const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secret}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params.toString(),
      });

      const stripeJson = (await stripeRes.json()) as { url?: string; error?: { message?: string } };
      if (!stripeRes.ok || !stripeJson.url) {
        return NextResponse.json(
          { error: stripeJson.error?.message || 'Unable to initiate Stripe Checkout session.' },
          { status: 502 }
        );
      }

      return NextResponse.json({
        ok: true,
        mode: 'stripe-checkout',
        checkoutUrl: stripeJson.url,
      });
    }

    // Local plan persistence when Stripe is not configured yet
    db.prepare('UPDATE workspaces SET plan = ?, updated_at = ? WHERE id = ?').run(
      data.plan,
      new Date().toISOString(),
      workspaceId
    );
    db.prepare('UPDATE users SET plan_label = ? WHERE id = ?').run(
      `${data.plan} Workspace`,
      userId
    );

    return NextResponse.json({
      ok: true,
      mode: 'local',
      plan: data.plan,
    });
  }

  if (data.action === 'invite-member') {
    const id = `tm-${crypto.randomUUID().slice(0, 10)}`;
    const name = data.email.split('@')[0] || 'Teammate';
    db.prepare(
      'INSERT INTO team_members (id, workspace_id, name, email, role, status) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, workspaceId, name, data.email.toLowerCase(), data.role, 'Pending');

    return NextResponse.json(
      {
        ok: true,
        member: {
          id,
          name,
          email: data.email.toLowerCase(),
          role: data.role,
          status: 'Pending',
        },
      },
      { status: 201 }
    );
  }

  if (data.action === 'add-card') {
    const check = paymentCardSchema.safeParse(data);
    if (!check.success) {
      return NextResponse.json(
        { error: check.error.issues[0]?.message ?? 'Invalid payment card fields.' },
        { status: 400 }
      );
    }

    // Security safeguard: strip PAN & CVC immediately; store ONLY tokenized last4/brand/expiry
    const digits = check.data.cardNumber.replace(/\s+/g, '');
    const last4 = digits.slice(-4);
    const brand = digits.startsWith('5') ? 'Mastercard' : 'Visa';

    const existingCountRow = db
      .prepare('SELECT COUNT(*) AS count FROM payment_methods WHERE workspace_id = ?')
      .get(workspaceId);
    const isDefault = Number(existingCountRow?.count ?? 0) === 0;
    const id = `pm-${crypto.randomUUID().slice(0, 10)}`;

    db.prepare(
      'INSERT INTO payment_methods (id, workspace_id, brand, last4, expiry, is_default, cardholder) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(id, workspaceId, brand, last4, check.data.expiry, isDefault ? 1 : 0, check.data.cardholder);

    return NextResponse.json(
      {
        ok: true,
        paymentMethod: {
          id,
          brand,
          last4,
          expiry: check.data.expiry,
          isDefault,
          cardholder: check.data.cardholder,
        },
      },
      { status: 201 }
    );
  }

  if (data.action === 'demo-checkout') {
    let savedMethod:
      | {
          id: string;
          brand: string;
          last4: string;
          expiry: string;
          isDefault: boolean;
          cardholder: string;
        }
      | undefined;

    if (data.cardNumber && data.cardNumber.trim().length > 0) {
      const cardCheck = paymentCardSchema.safeParse({
        cardholder: data.cardholder ?? '',
        cardNumber: data.cardNumber ?? '',
        expiry: data.expiry ?? '',
        cvc: data.cvc ?? '',
      });
      if (!cardCheck.success) {
        return NextResponse.json(
          { error: cardCheck.error.issues[0]?.message ?? 'Invalid demo card details.' },
          { status: 400 }
        );
      }

      // Security safeguard: strip PAN & CVC immediately; persist ONLY tokenized last4/brand/expiry
      const digits = cardCheck.data.cardNumber.replace(/\s+/g, '');
      const last4 = digits.slice(-4);
      const brand = digits.startsWith('5') ? 'Mastercard' : 'Visa';

      db.prepare('UPDATE payment_methods SET is_default = 0 WHERE workspace_id = ?').run(workspaceId);
      const pmId = `pm-${crypto.randomUUID().slice(0, 10)}`;
      db.prepare(
        'INSERT INTO payment_methods (id, workspace_id, brand, last4, expiry, is_default, cardholder) VALUES (?, ?, ?, ?, ?, 1, ?)'
      ).run(pmId, workspaceId, brand, last4, cardCheck.data.expiry, cardCheck.data.cardholder);

      savedMethod = {
        id: pmId,
        brand,
        last4,
        expiry: cardCheck.data.expiry,
        isDefault: true,
        cardholder: cardCheck.data.cardholder,
      };
    }

    const monthlyPrice =
      data.plan === 'Pro'
        ? data.billingCycle === 'yearly'
          ? 144
          : 15
        : data.billingCycle === 'yearly'
          ? 288
          : 29;
    const amountLabel = `$${monthlyPrice}.00`;
    const dateLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    const invoiceId = `INV-DEMO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    const invoiceDesc = `Blocera ${data.plan} Plan (${data.billingCycle} · Demo Checkout)`;

    db.prepare(
      'UPDATE workspaces SET plan = ?, billing_cycle = ?, updated_at = ? WHERE id = ?'
    ).run(data.plan, data.billingCycle, new Date().toISOString(), workspaceId);
    db.prepare('UPDATE users SET plan_label = ? WHERE id = ?').run(
      `${data.plan} Workspace`,
      userId
    );
    db.prepare(
      'INSERT INTO invoices (id, workspace_id, date, description, amount, status) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(invoiceId, workspaceId, dateLabel, invoiceDesc, amountLabel, 'Paid');

    appendActivity(db, workspaceId, 'Completed demo billing upgrade to', `${data.plan} Plan`);

    return NextResponse.json(
      {
        ok: true,
        mode: 'demo-checkout',
        plan: data.plan,
        billingCycle: data.billingCycle,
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
    const res = db
      .prepare('UPDATE team_members SET role = ? WHERE id = ? AND workspace_id = ? AND role != ?')
      .run(data.role, data.id, workspaceId, 'Owner');
    if (Number(res.changes) === 0) {
      return NextResponse.json({ error: 'Member not found or cannot change Owner.' }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  }

  if (data.action === 'set-default-card') {
    db.prepare('UPDATE payment_methods SET is_default = 0 WHERE workspace_id = ?').run(workspaceId);
    db.prepare('UPDATE payment_methods SET is_default = 1 WHERE id = ? AND workspace_id = ?').run(
      data.id,
      workspaceId
    );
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
    db.prepare('DELETE FROM team_members WHERE id = ? AND workspace_id = ? AND role != ?').run(
      parsed.data.id,
      workspaceId,
      'Owner'
    );
  } else {
    db.prepare('DELETE FROM payment_methods WHERE id = ? AND workspace_id = ?').run(
      parsed.data.id,
      workspaceId
    );
  }

  return NextResponse.json({ ok: true });
}
