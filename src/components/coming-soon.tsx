/** Full-page loading skeleton for role-gated layouts. */
export function PageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 space-y-4 px-4 py-16" aria-busy="true" aria-label="Loading">
      <div className="mx-auto h-8 w-28 animate-shimmer rounded-lg bg-muted" />
      <div className="h-32 w-full animate-shimmer rounded-xl bg-muted" />
    </main>
  );
}
