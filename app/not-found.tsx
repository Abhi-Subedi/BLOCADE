import Link from 'next/link';
import { BloceraLogo } from '@/components/ui/blocera-logo';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-background text-on-surface flex flex-col items-center justify-center p-6 text-center">
      <BloceraLogo size="lg" />
      <h1 className="mt-6 text-2xl font-bold tracking-tight">Page not found</h1>
      <p className="mt-2 max-w-md text-sm text-on-surface-muted">
        The document or workspace route you requested does not exist or has been moved.
      </p>
      <div className="mt-6 flex items-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-on-primary"
        >
          Back to Dashboard
        </Link>
        <Link
          href="/pages"
          className="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-medium text-on-surface hover:bg-surface-subtle"
        >
          Browse All Pages
        </Link>
      </div>
    </div>
  );
}
