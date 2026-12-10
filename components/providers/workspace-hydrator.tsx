'use client';

import { useEffect, useRef } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { apiFetch, apiWorkspaceService, type AuthSessionResponse } from '@/services/workspace-service';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function WorkspaceHydrator() {
  const hydrateFromServer = useWorkspaceStore((state) => state.hydrateFromServer);
  const setAuthMeta = useWorkspaceStore((state) => state.setAuthMeta);
  const clearLocalWorkspaceData = useWorkspaceStore((state) => state.clearLocalWorkspaceData);
  const syncedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    let subscription: { unsubscribe: () => void } | null = null;

    const exchangeSupabaseSession = async (accessToken: string) => {
      if (!accessToken || syncedTokenRef.current === accessToken) return;
      syncedTokenRef.current = accessToken;

      const exchanged = await apiFetch<AuthSessionResponse>('/api/auth/supabase-session', {
        method: 'POST',
        body: { accessToken },
      });

      if (!active) return;
      if (exchanged.ok && exchanged.data?.authenticated && exchanged.data.snapshot) {
        hydrateFromServer(exchanged.data.snapshot, {
          authenticated: true,
          needsFirstAccount: false,
          capabilities: exchanged.data.capabilities,
        });
      } else {
        // Allow a later SIGNED_IN to retry if this exchange failed.
        syncedTokenRef.current = null;
      }
    };

    const bootstrap = async () => {
      // Cookie/session check first: only exchange a Supabase token when the server says we are a guest.
      const session = await apiWorkspaceService.loadSession();
      if (!active) return;

      const serverAuthenticated = Boolean(session?.authenticated && session.snapshot);

      if (!session) {
        setAuthMeta({ authStatus: 'guest' });
      } else if (serverAuthenticated && session.snapshot) {
        hydrateFromServer(session.snapshot, {
          authenticated: true,
          needsFirstAccount: session.needsFirstAccount,
          capabilities: session.capabilities,
        });
      } else {
        setAuthMeta({
          authStatus: 'guest',
          needsFirstAccount: session.needsFirstAccount,
          capabilities: session.capabilities,
        });
      }

      const supabase = getSupabaseBrowserClient();
      if (!supabase) return;

      // A fresh page load with a live Supabase token may need a server session, but only if
      // the cookie session check above did not already authenticate us.
      if (!serverAuthenticated) {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        if (data.session?.access_token) {
          await exchangeSupabaseSession(data.session.access_token);
        }
      }

      if (!active) return;

      const {
        data: { subscription: authSubscription },
      } = supabase.auth.onAuthStateChange((event, authSession) => {
        if (!active) return;
        if (event === 'SIGNED_IN' && authSession?.access_token) {
          // Exchange once per sign-in. Token refreshes and INITIAL_SESSION do not create sessions.
          void exchangeSupabaseSession(authSession.access_token);
        } else if (event === 'SIGNED_OUT') {
          syncedTokenRef.current = null;
          clearLocalWorkspaceData();
        }
      });
      subscription = authSubscription;
    };

    void bootstrap();

    return () => {
      active = false;
      subscription?.unsubscribe();
    };
  }, [clearLocalWorkspaceData, hydrateFromServer, setAuthMeta]);

  return null;
}
