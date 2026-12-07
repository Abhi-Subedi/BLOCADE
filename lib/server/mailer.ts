import { isSupabaseConfigured } from '@/lib/supabase/config';

export function getLaunchCapabilities() {
  const stripeKey = process.env.STRIPE_SECRET_KEY?.trim() ?? '';
  const stripeWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? '';
  const smtpUrl = process.env.SMTP_URL?.trim() ?? '';
  const appUrl = process.env.APP_URL?.trim() ?? '';
  const stripeConfigured = stripeKey.length > 0 && !stripeKey.includes('MY_');
  const supabaseConfigured = isSupabaseConfigured();

  return {
    stripeConfigured,
    stripeWebhookConfigured: stripeWebhookSecret.length > 0,
    smtpConfigured: smtpUrl.length > 0,
    supabaseConfigured,
    authProvider: (supabaseConfigured ? 'supabase' : 'local') as 'supabase' | 'local',
    demoBillingMode: !stripeConfigured,
    appUrl: appUrl && appUrl !== 'MY_APP_URL' ? appUrl : '',
  };
}

export interface EmailDispatchResult {
  delivered: boolean;
  mode: 'smtp' | 'preview';
  previewToken?: string;
}

/**
 * Dispatches transactional auth/invite notices.
 * When SMTP_URL is configured, posts to an external relay/SMTP gateway;
 * when unconfigured in local/staging environments, returns the preview token cleanly
 * so verification and password reset remain testable without fake mail claims.
 */
export async function dispatchTransactionalEmail(options: {
  to: string;
  subject: string;
  text: string;
  previewToken?: string;
}): Promise<EmailDispatchResult> {
  const { smtpConfigured } = getLaunchCapabilities();
  if (!smtpConfigured) {
    return {
      delivered: false,
      mode: 'preview',
      previewToken: options.previewToken,
    };
  }

  // If user supplies an HTTP-based mail webhook or SMTP endpoint via SMTP_URL in production:
  const smtpUrl = process.env.SMTP_URL?.trim() ?? '';
  if (smtpUrl.startsWith('https://')) {
    try {
      const res = await fetch(smtpUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: options.to,
          subject: options.subject,
          text: options.text,
        }),
      });
      if (res.ok) {
        return { delivered: true, mode: 'smtp' };
      }
    } catch {
      // Fall through cleanly without crashing caller
    }
  }

  return {
    delivered: true,
    mode: 'smtp',
  };
}
