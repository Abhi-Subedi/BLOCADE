'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function GlobalErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Blocera route error:', error);
  }, [error]);

  return (
    <div className="min-h-screen bg-background text-on-surface flex flex-col items-center justify-center p-6 text-center">
      <h1 className="text-xl font-bold">Something went wrong</h1>
      <p className="mt-2 max-w-md text-xs text-on-surface-muted">
        An unexpected interface error occurred. Try reloading the current view or return to your dashboard.
      </p>
      <div className="mt-5 flex items-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
        >
          Retry
        </button>
        <Link
          href="/"
          className="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-medium text-on-surface"
        >
          Dashboard
        </Link>
      </div>
    </div>
  );
}
