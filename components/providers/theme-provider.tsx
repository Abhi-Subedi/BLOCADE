'use client';

import { useEffect } from 'react';
import { useWorkspaceStore } from '@/stores/workspace-store';

const ACCENT_PALETTES: Record<
  string,
  {
    light: { primary: string; container: string; onContainer: string };
    dark: { primary: string; container: string; onContainer: string };
  }
> = {
  Indigo: {
    light: { primary: '#494BD6', container: '#F2EFFF', onContainer: '#2F2EBE' },
    dark: { primary: '#6366F1', container: '#232146', onContainer: '#C7D2FE' },
  },
  Cobalt: {
    light: { primary: '#1D4ED8', container: '#EFF6FF', onContainer: '#1E40AF' },
    dark: { primary: '#3B82F6', container: '#172554', onContainer: '#BFDBFE' },
  },
  Emerald: {
    light: { primary: '#047857', container: '#ECFDF5', onContainer: '#065F46' },
    dark: { primary: '#10B981', container: '#064E3B', onContainer: '#A7F3D0' },
  },
  Amber: {
    light: { primary: '#B45309', container: '#FFFBEB', onContainer: '#92400E' },
    dark: { primary: '#F59E0B', container: '#451A03', onContainer: '#FDE68A' },
  },
};

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useWorkspaceStore((state) => state.theme);
  const density = useWorkspaceStore((state) => state.density);
  const accentLabel = useWorkspaceStore((state) => state.accentLabel);

  useEffect(() => {
    const root = document.documentElement;
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');

    const applyThemeAndAccent = () => {
      const isDark = theme === 'dark' || (theme === 'system' && mediaQuery.matches);
      root.classList.toggle('dark', isDark);

      const palette = ACCENT_PALETTES[accentLabel] ?? ACCENT_PALETTES.Indigo;
      const tokens = isDark ? palette.dark : palette.light;
      root.style.setProperty('--primary', tokens.primary);
      root.style.setProperty('--primary-container', tokens.container);
      root.style.setProperty('--on-primary-container', tokens.onContainer);
    };

    applyThemeAndAccent();

    const handleChange = () => {
      if (theme === 'system') applyThemeAndAccent();
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [theme, accentLabel]);

  useEffect(() => {
    document.documentElement.dataset.density = density;
  }, [density]);

  return <>{children}</>;
}
