import { createClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig, isSupabaseConfigured } from '@/lib/supabase/config';

export interface VerifiedSupabaseUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export async function verifySupabaseAccessToken(
  accessToken: string
): Promise<VerifiedSupabaseUser | null> {
  if (!isSupabaseConfigured()) return null;
  const cleanToken = accessToken.trim();
  if (!cleanToken) return null;

  const { url, publishableKey } = getSupabasePublicConfig();
  const supabase = createClient(url, publishableKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });

  try {
    const { data, error } = await supabase.auth.getUser(cleanToken);
    if (error || !data.user || !data.user.email) {
      return null;
    }

    const metaName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name.trim()
        : '';
    const fallbackName = data.user.email.split('@')[0] || 'Blocera User';

    return {
      id: data.user.id,
      email: data.user.email.toLowerCase(),
      name: metaName || fallbackName,
      emailVerified: Boolean(data.user.email_confirmed_at || data.user.confirmed_at),
    };
  } catch {
    return null;
  }
}
