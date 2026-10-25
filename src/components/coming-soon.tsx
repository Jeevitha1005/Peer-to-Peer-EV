/** Full-page loading skeleton for role-gated layouts. */
export function PageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 space-y-4 px-4 py-16" aria-busy="true" aria-label="Loading">
      <div className="mx-auto h-8 w-28 animate-shimmer rounded-lg bg-muted" />
      <div className="h-32 w-full animate-shimmer rounded-xl bg-muted" />
    </main>
  );
}

/** Listing wizard placeholder: step indicator + card with fields + the Back/Next row, so nothing jumps on load. */
export function WizardSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl" aria-busy="true" aria-label="Loading the listing form">
      <div className="flex gap-3">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-11 flex-1 animate-shimmer rounded-full bg-muted" />
        ))}
      </div>
      <div className="mt-6 space-y-5 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="h-6 w-32 animate-shimmer rounded bg-muted" />
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="space-y-2">
            <div className="h-4 w-24 animate-shimmer rounded bg-muted" />
            <div className="h-11 w-full animate-shimmer rounded-lg bg-muted" />
          </div>
        ))}
        <div className="h-24 w-full animate-shimmer rounded-lg bg-muted" />
        <div className="flex justify-between pt-2">
          <div className="h-11 w-24 animate-shimmer rounded-lg bg-muted" />
          <div className="h-11 w-24 animate-shimmer rounded-lg bg-muted" />
        </div>
      </div>
    </div>
  );
}
