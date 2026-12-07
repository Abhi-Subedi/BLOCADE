import clientConfigJson from '@/supabase/client-config.json';

export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

export function getSupabasePublicConfig(): SupabasePublicConfig {
  const envUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const envKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  const url = (envUrl && !envUrl.includes('MY_') ? envUrl : clientConfigJson.url).replace(/\/+$/, '');
  const publishableKey = envKey && !envKey.includes('MY_') ? envKey : clientConfigJson.publishableKey;

  return {
    url,
    publishableKey,
  };
}

export function isSupabaseConfigured(): boolean {
  const { url, publishableKey } = getSupabasePublicConfig();
  return url.startsWith('https://') && publishableKey.length > 0;
}
