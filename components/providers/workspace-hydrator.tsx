'use client';

import { useEffect, useRef } from 'react';
import { getSupabaseBrowserClient } from '@/lib/supabase/client';
import { apiFetch, apiWorkspaceService, type AuthSessionResponse } from '@/services/workspace-service';
import { useWorkspaceStore } from '@/stores/workspace-store';

export function WorkspaceHydrator() {
  const hydrateFromServer = useWorkspaceStore((state) => state.hydrateFromServer);
  const setAuthMeta = useWorkspaceStore((state) => state.setAuthMeta);
  const syncedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;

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
          sessionToken: exchanged.data.sessionToken,
        });
      }
    };

    void apiWorkspaceService.loadSession().then((session) => {
      if (!active) return;
      if (!session) {
        setAuthMeta({ authStatus: 'guest' });
        return;
      }

      if (session.authenticated && session.snapshot) {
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
    });

    const supabase = getSupabaseBrowserClient();
    if (!supabase) {
      return () => {
        active = false;
      };
    }

    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      if (data.session?.access_token) {
        void exchangeSupabaseSession(data.session.access_token);
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') &&
        session?.access_token
      ) {
        void exchangeSupabaseSession(session.access_token);
      } else if (event === 'SIGNED_OUT') {
        syncedTokenRef.current = null;
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [hydrateFromServer, setAuthMeta]);

  return null;
}
