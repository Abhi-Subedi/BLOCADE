import { createClient } from '@supabase/supabase-js';
import { getSupabasePublicConfig, isSupabaseConfigured } from '@/lib/supabase/config';

export interface VerifiedSupabaseUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export interface DeleteSupabaseUserResult {
  ok: boolean;
  skipped?: boolean;
  error?: string;
}

/**
 * Deletes a Supabase Auth user via the Admin API (SEC-010).
 *
 * Requires `SUPABASE_SERVICE_ROLE_KEY`. The key is never logged or returned.
 * When the key is absent the operation is reported as skipped so callers can
 * decide how to behave in production vs. development.
 */
export async function deleteSupabaseUser(
  supabaseUserId: string
): Promise<DeleteSupabaseUserResult> {
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceRoleKey) {
    return {
      ok: false,
      skipped: true,
      error: 'SUPABASE_SERVICE_ROLE_KEY not configured',
    };
  }

  const { url } = getSupabasePublicConfig();
  if (!url || !isSupabaseConfigured()) {
    return {
      ok: false,
      skipped: true,
      error: 'Supabase is not configured',
    };
  }

  const endpoint = `${url.replace(/\/+$/, '')}/auth/v1/admin/users/${encodeURIComponent(
    supabaseUserId
  )}`;

  try {
    const response = await fetch(endpoint, {
      method: 'DELETE',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Supabase admin delete failed with status ${response.status}`,
      };
    }

    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : 'Supabase admin delete failed',
    };
  }
}

export async function verifySupabaseAccessToken(
  accessToken: string
): Promise<VerifiedSupabaseUser | null> {
  if (!isSupabaseConfigured()) return null;
  const cleanToken = accessToken.trim();
  if (!cleanToken) return null;

  // Reject tokens that are not 3-segment JWTs before making an external auth call.
  const segments = cleanToken.split('.');
  if (segments.length !== 3 || segments.some((segment) => segment.length === 0)) {
    return null;
  }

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
