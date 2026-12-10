import crypto from 'node:crypto';

export type PaidPlan = 'Pro' | 'Team';
export type BillingCycle = 'monthly' | 'yearly';

/** Stripe signature timestamps older/newer than this are rejected (replay window). */
export const STRIPE_SIGNATURE_TOLERANCE_SECONDS = 5 * 60;

const PRICE_ENV_VARS: Record<PaidPlan, Record<BillingCycle, string>> = {
  Pro: {
    monthly: 'STRIPE_PRICE_PRO_MONTH',
    yearly: 'STRIPE_PRICE_PRO_YEAR',
  },
  Team: {
    monthly: 'STRIPE_PRICE_TEAM_MONTH',
    yearly: 'STRIPE_PRICE_TEAM_YEAR',
  },
};

export interface StripeCallResult<T> {
  ok: boolean;
  data?: T;
  error?: string;
  status: number;
}

export function getStripeSecretKey(): string {
  return process.env.STRIPE_SECRET_KEY?.trim() ?? '';
}

export function isStripeConfigured(): boolean {
  const key = getStripeSecretKey();
  return key.length > 0 && !key.includes('MY_');
}

function readEnvValue(name: string): string {
  const value = process.env[name]?.trim() ?? '';
  return value && !value.includes('MY_') ? value : '';
}

/**
 * Resolve the configured Stripe Price ID for a plan + cycle.
 * Amounts must never be computed in code; the Price object is the source of truth.
 */
export function getStripePriceId(plan: PaidPlan, cycle: BillingCycle): string | null {
  const envName = PRICE_ENV_VARS[plan][cycle];
  const value = readEnvValue(envName);
  return value || null;
}

export function planFromPriceId(priceId: unknown): PaidPlan | null {
  if (typeof priceId !== 'string' || priceId.length === 0) return null;
  const plans: PaidPlan[] = ['Pro', 'Team'];
  const cycles: BillingCycle[] = ['monthly', 'yearly'];
  for (const plan of plans) {
    for (const cycle of cycles) {
      if (getStripePriceId(plan, cycle) === priceId) return plan;
    }
  }
  return null;
}

/**
 * Verify a Stripe `Stripe-Signature` header against the raw request body.
 * Enforces a timestamp tolerance and uses a constant-time comparison.
 */
export function verifyStripeSignature(
  payload: string,
  signatureHeader: string,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000)
): boolean {
  if (!secret || !signatureHeader) return false;

  let timestamp: string | undefined;
  const signatures: string[] = [];

  for (const part of signatureHeader.split(',')) {
    const separator = part.indexOf('=');
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    const value = part.slice(separator + 1).trim();
    if (key === 't') timestamp = value;
    else if (key === 'v1') signatures.push(value);
  }

  if (!timestamp || signatures.length === 0) return false;
  if (!/^\d+$/.test(timestamp)) return false;

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  if (Math.abs(nowSeconds - timestampSeconds) > STRIPE_SIGNATURE_TOLERANCE_SECONDS) {
    return false;
  }

  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest();

  return signatures.some((signature) => {
    const provided = Buffer.from(signature, 'hex');
    if (provided.length !== expected.length) return false;
    return crypto.timingSafeEqual(provided, expected);
  });
}

/**
 * Ensure the event was produced by the same Stripe mode as the configured key.
 * Returns true when no key is configured (nothing to compare against).
 */
export function isStripeLivemodeConsistent(eventLivemode: unknown): boolean {
  const key = getStripeSecretKey();
  const liveKey = key.startsWith('sk_live_');
  const testKey = key.startsWith('sk_test_');
  if (!liveKey && !testKey) return true;
  if (typeof eventLivemode !== 'boolean') return false;
  return liveKey ? eventLivemode === true : eventLivemode === false;
}

interface StripeApiError {
  error?: { message?: string };
}

export async function createStripeCheckoutSession(input: {
  workspaceId: string;
  plan: PaidPlan;
  billingCycle: BillingCycle;
  priceId: string;
  baseUrl: string;
}): Promise<StripeCallResult<{ url: string }>> {
  const secret = getStripeSecretKey();
  if (!secret) {
    return { ok: false, status: 503, error: 'Billing is not configured.' };
  }

  const params = new URLSearchParams();
  params.set('mode', 'subscription');
  params.set(
    'success_url',
    `${input.baseUrl}/billing?checkout=success&plan=${encodeURIComponent(input.plan)}`
  );
  params.set('cancel_url', `${input.baseUrl}/billing?checkout=cancelled`);
  params.set('client_reference_id', input.workspaceId);
  params.set('metadata[workspaceId]', input.workspaceId);
  params.set('metadata[plan]', input.plan);
  params.set('line_items[0][quantity]', '1');
  // Use a configured Price ID so the amount comes from Stripe, never from code.
  params.set('line_items[0][price]', input.priceId);

  try {
    const res = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const json = (await res.json()) as { url?: string } & StripeApiError;
    if (!res.ok || !json.url) {
      return {
        ok: false,
        status: 502,
        error: json.error?.message || 'Unable to initiate Stripe Checkout session.',
      };
    }
    return { ok: true, status: 200, data: { url: json.url } };
  } catch {
    return { ok: false, status: 502, error: 'Unable to reach Stripe.' };
  }
}

export async function createStripePortalSession(input: {
  customerId: string;
  returnUrl: string;
}): Promise<StripeCallResult<{ url: string }>> {
  const secret = getStripeSecretKey();
  if (!secret) {
    return { ok: false, status: 503, error: 'Billing is not configured.' };
  }

  const params = new URLSearchParams();
  params.set('customer', input.customerId);
  params.set('return_url', input.returnUrl);

  try {
    const res = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params.toString(),
    });

    const json = (await res.json()) as { url?: string } & StripeApiError;
    if (!res.ok || !json.url) {
      return {
        ok: false,
        status: 502,
        error: json.error?.message || 'Unable to open the Stripe billing portal.',
      };
    }
    return { ok: true, status: 200, data: { url: json.url } };
  } catch {
    return { ok: false, status: 502, error: 'Unable to reach Stripe.' };
  }
}
