export default function RootLoading() {
  return (
    <div className="min-h-screen bg-background p-6 sm:p-10">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-28 animate-pulse rounded-xl border border-border bg-surface" />
          <div className="h-28 animate-pulse rounded-xl border border-border bg-surface" />
          <div className="h-28 animate-pulse rounded-xl border border-border bg-surface" />
        </div>
        <div className="h-64 animate-pulse rounded-xl border border-border bg-surface" />
      </div>
    </div>
  );
}
