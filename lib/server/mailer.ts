import { getAuthProvider, isDemoMode, isProduction } from '@/lib/server/env';
import { isSupabaseConfigured } from '@/lib/supabase/config';

const EMAIL_REQUEST_TIMEOUT_MS = 10_000;
const EMAIL_RETRY_DELAY_MS = 500;

export function getLaunchCapabilities() {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
  const smtpUrl = process.env.SMTP_URL?.trim() ?? '';
  const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const appUrl = process.env.APP_URL?.trim() ?? '';
  const stripeConfigured = stripeKey.length > 0 && !stripeKey.includes('MY_');
  const supabaseConfigured = isSupabaseConfigured();
  const demoBillingFlag = process.env.DEMO_BILLING_MODE?.trim() === '1';
  const demoBillingMode = isProduction() ? demoBillingFlag : demoBillingFlag || !stripeConfigured;

  return {
    stripeConfigured,
    stripeWebhookConfigured: stripeWebhookSecret.length > 0 && !stripeWebhookSecret.includes('MY_'),
    // Only the Resend API and HTTPS relay are actually dispatchable today.
    smtpConfigured: resendApiKey.length > 0 || smtpUrl.startsWith('https://'),
    supabaseConfigured,
    authProvider: getAuthProvider(),
    demoMode: isDemoMode(),
    demoBillingMode,
    appUrl: appUrl && appUrl !== 'MY_APP_URL' ? appUrl : '',
  };
}

export interface EmailDispatchResult {
  delivered: boolean;
  mode: 'smtp' | 'preview' | 'resend';
  previewToken?: string;
  error?: string;
}

type PostJsonResult =
  | { ok: true }
  | { ok: false; status?: number; error: string };

function describeRequestError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (name === 'TimeoutError' || name === 'AbortError') {
    return 'Email provider request timed out';
  }
  return 'Network error contacting email provider';
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * POSTs JSON to an email provider. Retries once with a short backoff only for
 * 5xx responses or network/timeout failures. Secrets are never logged.
 */
async function postJsonWithRetry(
  url: string,
  body: unknown,
  headers: Record<string, string>
): Promise<PostJsonResult> {
  let lastError = 'Email provider request failed';
  let lastStatus: number | undefined;

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(EMAIL_REQUEST_TIMEOUT_MS),
      });

      if (res.ok) {
        return { ok: true };
      }

      lastStatus = res.status;
      lastError = `Email provider responded with status ${res.status}`;

      // 4xx is a permanent failure: do not retry.
      if (res.status < 500) {
        return { ok: false, status: res.status, error: lastError };
      }
    } catch (error) {
      lastStatus = undefined;
      lastError = describeRequestError(error);
    }

    if (attempt === 0) {
      await delay(EMAIL_RETRY_DELAY_MS);
    }
  }

  return { ok: false, status: lastStatus, error: lastError };
}

/**
 * Dispatches transactional auth/invite notices.
 *
 * Delivery is only reported as successful when the provider accepted the
 * message (HTTP 2xx). Otherwise the result carries `delivered: false` and a
 * typed error. In non-production, an explicit ALLOW_DEV_TOKEN_PREVIEW=1 can
 * return the preview token so verification and reset remain testable without
 * claiming that mail was sent.
 */
export async function dispatchTransactionalEmail(options: {
  to: string;
  subject: string;
  text: string;
  previewToken?: string;
}): Promise<EmailDispatchResult> {
  const resendApiKey = process.env.RESEND_API_KEY?.trim() ?? '';
  const smtpUrl = process.env.SMTP_URL?.trim() ?? '';

  if (resendApiKey) {
    const from = process.env.EMAIL_FROM?.trim() ?? '';
    const replyTo = process.env.EMAIL_REPLY_TO?.trim() ?? '';
    const payload: Record<string, unknown> = {
      from,
      to: options.to,
      subject: options.subject,
      text: options.text,
    };
    if (replyTo) {
      payload.reply_to = replyTo;
    }

    const result = await postJsonWithRetry('https://api.resend.com/emails', payload, {
      Authorization: `Bearer ${resendApiKey}`,
    });

    if (result.ok) {
      return { delivered: true, mode: 'resend' };
    }

    console.warn(`[mailer] resend dispatch failed${result.status ? ` (status ${result.status})` : ''}`);
    return { delivered: false, mode: 'resend', error: result.error };
  }

  if (smtpUrl.startsWith('https://')) {
    const result = await postJsonWithRetry(
      smtpUrl,
      {
        to: options.to,
        subject: options.subject,
        text: options.text,
      },
      {}
    );

    if (result.ok) {
      return { delivered: true, mode: 'smtp' };
    }

    console.warn(`[mailer] smtp dispatch failed${result.status ? ` (status ${result.status})` : ''}`);
    return { delivered: false, mode: 'smtp', error: result.error };
  }

  if (!isProduction() && process.env.ALLOW_DEV_TOKEN_PREVIEW === '1') {
    return {
      delivered: false,
      mode: 'preview',
      previewToken: options.previewToken,
    };
  }

  return {
    delivered: false,
    mode: 'smtp',
    error: 'Email provider not configured',
  };
}
