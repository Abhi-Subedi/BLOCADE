export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

/**
 * Reads Supabase public configuration from environment variables only.
 * There is intentionally no filesystem/config-file fallback: with no env,
 * the app runs in local mode and never contacts Supabase (SEC-006).
 */
export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim();
  const publishableKey = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
  return { url, publishableKey };
}

export function isSupabaseConfigured(): boolean {
  const { url, publishableKey } = getSupabasePublicConfig();
  return (
    url.startsWith('https://') &&
    publishableKey.length > 0 &&
    !url.includes('MY_') &&
    !publishableKey.includes('MY_')
  );
}
