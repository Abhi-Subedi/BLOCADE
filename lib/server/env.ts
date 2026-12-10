import { isSupabaseConfigured } from '@/lib/supabase/config';

const BUILD_PHASE = 'phase-production-build';
const MIN_AUTH_SECRET_LENGTH = 32;

export type AuthProvider = 'supabase' | 'local';

export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production';
}

/**
 * Resolves the active auth provider.
 *
 * An explicit, valid `AUTH_PROVIDER` always wins. Otherwise the provider is
 * derived from configuration: Supabase when it is fully configured, local
 * otherwise. This keeps development/tests running without Supabase env while
 * production is expected to set `AUTH_PROVIDER` explicitly (SEC-002).
 */
export function getAuthProvider(): AuthProvider {
  const explicit = process.env.AUTH_PROVIDER?.trim().toLowerCase();
  if (explicit === 'supabase' || explicit === 'local') {
    return explicit;
  }
  return isSupabaseConfigured() ? 'supabase' : 'local';
}

/**
 * Demo mode includes seeded team members, invoices, payment methods, shares,
 * and a Pro plan by default. It is on outside production unless explicitly
 * disabled, and can be forced on in production with `DEMO_MODE=1`.
 */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE === '1' || process.env.NODE_ENV !== 'production';
}

export function isDemoBillingMode(): boolean {
  return process.env.DEMO_BILLING_MODE === '1' || process.env.NODE_ENV !== 'production';
}

/**
 * Fails fast when required production configuration is missing.
 *
 * Must be called lazily from request handlers (or session helpers), never at
 * module top level — otherwise `next build` would fail while collecting page
 * data. The build phase is explicitly skipped for the same reason (SEC-005).
 */
export function assertServerConfig(): void {
  if (process.env.NEXT_PHASE === BUILD_PHASE) {
    return;
  }
  if (!isProduction()) {
    return;
  }

  const explicitProvider = process.env.AUTH_PROVIDER?.trim().toLowerCase();
  if (explicitProvider && explicitProvider !== 'supabase' && explicitProvider !== 'local') {
    throw new Error(
      `Invalid AUTH_PROVIDER="${explicitProvider}". Expected "supabase" or "local".`
    );
  }

  const secret = process.env.AUTH_SECRET?.trim() ?? '';
  if (secret.length < MIN_AUTH_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SECRET is required in production and must be at least ${MIN_AUTH_SECRET_LENGTH} characters. Generate one with: openssl rand -base64 48`
    );
  }

  const previousSecret = process.env.AUTH_SECRET_PREVIOUS?.trim() ?? '';
  if (previousSecret.length > 0 && previousSecret.length < MIN_AUTH_SECRET_LENGTH) {
    throw new Error(
      `AUTH_SECRET_PREVIOUS must be at least ${MIN_AUTH_SECRET_LENGTH} characters when set.`
    );
  }

  if (getAuthProvider() === 'supabase' && !isSupabaseConfigured()) {
    throw new Error(
      'AUTH_PROVIDER=supabase requires NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to be configured.'
    );
  }
}
