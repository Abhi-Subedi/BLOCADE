'use client';

import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import { getSupabasePublicConfig, isSupabaseConfigured } from '@/lib/supabase/config';

// Tab-scoped storage: the Supabase session survives a page reload in the same tab
// but is never written to localStorage (no cross-tab / cross-account leakage).
const sessionStorageAuth: SupportedStorage = {
  getItem: (key) => {
    if (typeof window === 'undefined') return null;
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem: (key, value) => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
      // Storage may be unavailable (private mode / quota); session stays in memory for this page.
    }
  },
  removeItem: (key) => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.removeItem(key);
    } catch {
      // Ignore storage access failures.
    }
  },
};

let browserClient: SupabaseClient | null = null;

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (typeof window === 'undefined') return null;
  if (!isSupabaseConfigured()) return null;

  if (!browserClient) {
    const { url, publishableKey } = getSupabasePublicConfig();
    browserClient = createClient(url, publishableKey, {
      auth: {
        storage: sessionStorageAuth,
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }

  return browserClient;
}
