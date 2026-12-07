'use client';

import { createClient, type SupabaseClient, type SupportedStorage } from '@supabase/supabase-js';
import { getSupabasePublicConfig, isSupabaseConfigured } from '@/lib/supabase/config';

// In-memory storage adapter keeps Supabase JWTs out of localStorage and sessionStorage
const inMemoryAuthMap = new Map<string, string>();
const memoryAuthStorage: SupportedStorage = {
  getItem: (key) => inMemoryAuthMap.get(key) ?? null,
  setItem: (key, value) => {
    inMemoryAuthMap.set(key, value);
  },
  removeItem: (key) => {
    inMemoryAuthMap.delete(key);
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
        storage: memoryAuthStorage,
        flowType: 'implicit',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
      },
    });
  }

  return browserClient;
}
