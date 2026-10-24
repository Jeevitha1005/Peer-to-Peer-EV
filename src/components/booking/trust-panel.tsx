import { BadgeCheck, CircleCheck, CircleDashed, ShieldCheck, Star } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ProviderTrustDto } from "@/server/listings/trust";

const monthYear = new Intl.DateTimeFormat("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const shortDate = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" });

function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("flex items-center gap-0.5", className)} aria-label={`${rating} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <Star key={i} className={cn("size-3.5", i < Math.round(rating) ? "fill-warning text-warning" : "text-subtle")} strokeWidth={1.75} aria-hidden />
      ))}
    </span>
  );
}

/** "Can I trust this provider with my money?" — answered with facts Plugo can back up (no KYC). */
export function TrustPanel({ trust }: { trust: ProviderTrustDto }) {
  return (
    <section className="rounded-xl border bg-card p-5" aria-labelledby="trust-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="trust-heading" className="flex items-center gap-2 text-lg font-semibold">
          <ShieldCheck className="size-5 text-primary" strokeWidth={1.75} /> About the provider
        </h2>
        {trust.badge === "TRUSTED" && (
          <span className="flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-sm font-semibold text-primary-foreground">
            <BadgeCheck className="size-4" strokeWidth={1.75} /> Trusted provider
          </span>
        )}
        {trust.badge === "NEW" && <span className="rounded-full border px-3 py-1 text-sm text-muted-foreground">New provider</span>}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-3 text-center">
        <div className="rounded-lg bg-muted/60 p-3">
          <dt className="text-xs text-muted-foreground">Rating</dt>
          <dd className="mt-1 font-heading text-lg font-semibold">{trust.ratingAvg !== null ? trust.ratingAvg.toFixed(1) : "—"}</dd>
          <dd className="text-xs text-muted-foreground">
            {trust.ratingCount} {trust.ratingCount === 1 ? "review" : "reviews"}
          </dd>
        </div>
        <div className="rounded-lg bg-muted/60 p-3">
          <dt className="text-xs text-muted-foreground">Completed</dt>
          <dd className="mt-1 font-heading text-lg font-semibold">{trust.completedBookings}</dd>
          <dd className="text-xs text-muted-foreground">bookings</dd>
        </div>
        <div className="rounded-lg bg-muted/60 p-3">
          <dt className="text-xs text-muted-foreground">On Plugo since</dt>
          <dd className="mt-1 font-heading text-lg font-semibold">{monthYear.format(new Date(trust.memberSince))}</dd>
          <dd className="text-xs text-muted-foreground">{trust.providerName}</dd>
        </div>
      </dl>

      <ul className="mt-4 space-y-2 text-sm">
        {trust.checks.map((c) => (
          <li key={c.label} className="flex items-start gap-2">
            {c.ok ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" strokeWidth={1.75} aria-label="Yes" />
            ) : (
              <CircleDashed className="mt-0.5 size-4 shrink-0 text-subtle" strokeWidth={1.75} aria-label="Not yet" />
            )}
            <span className={cn(!c.ok && "text-muted-foreground")}>{c.label}</span>
          </li>
        ))}
      </ul>

      <p className="mt-4 rounded-lg bg-accent/50 p-3 text-sm">
        <span className="font-medium">How your payment is protected:</span> your booking is confirmed only after your bank&apos;s payment is matched or the
        provider confirms it. The exact address is shown only then. Ratings come only from drivers whose booking was completed.
      </p>

      {trust.reviews.length > 0 && (
        <div className="mt-5">
          <h3 className="text-sm font-semibold">Recent reviews</h3>
          <ul className="mt-2 divide-y">
            {trust.reviews.map((r, i) => (
              <li key={`${r.createdAt}-${i}`} className="py-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-medium">{r.author}</span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Stars rating={r.rating} /> {shortDate.format(new Date(r.createdAt))}
                  </span>
                </div>
                {r.comment && <p className="mt-1 text-sm text-muted-foreground">{r.comment}</p>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
