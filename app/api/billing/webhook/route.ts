import crypto from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/server/db';

function verifyStripeSignature(payload: string, sigHeader: string, secret: string): boolean {
  const parts = Object.fromEntries(
    sigHeader.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k?.trim(), v?.trim()];
    })
  );

  const timestamp = parts.t;
  const v1 = parts.v1;
  if (!timestamp || !v1) return false;

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest('hex');

  const a = Buffer.from(v1, 'hex');
  const b = Buffer.from(expected, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return NextResponse.json(
      { error: 'STRIPE_WEBHOOK_SECRET is not configured.' },
      { status: 503 }
    );
  }

  const sigHeader = req.headers.get('stripe-signature') ?? '';
  const rawBody = await req.text();

  if (!verifyStripeSignature(rawBody, sigHeader, secret)) {
    return NextResponse.json({ error: 'Invalid Stripe webhook signature.' }, { status: 400 });
  }

  let event: {
    type?: string;
    data?: {
      object?: {
        id?: string;
        amount_total?: number;
        metadata?: { workspaceId?: string; plan?: string };
      };
    };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: 'Invalid webhook payload.' }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed') {
    const obj = event.data?.object;
    const workspaceId = obj?.metadata?.workspaceId;
    const plan = obj?.metadata?.plan;

    if (workspaceId && (plan === 'Pro' || plan === 'Team')) {
      const db = getDb();
      db.prepare('UPDATE workspaces SET plan = ?, updated_at = ? WHERE id = ?').run(
        plan,
        new Date().toISOString(),
        workspaceId
      );

      const ws = db.prepare('SELECT owner_id FROM workspaces WHERE id = ?').get(workspaceId);
      if (ws) {
        db.prepare('UPDATE users SET plan_label = ? WHERE id = ?').run(
          `${plan} Workspace`,
          String(ws.owner_id)
        );
      }

      const amountDollars = ((obj?.amount_total ?? 0) / 100).toFixed(2);
      db.prepare(
        'INSERT INTO invoices (id, workspace_id, date, description, amount, status) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        `INV-${Date.now().toString().slice(-6)}`,
        workspaceId,
        new Date().toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }),
        `Blocera ${plan} Subscription`,
        `$${amountDollars}`,
        'Paid'
      );
    }
  }

  return NextResponse.json({ received: true });
}
