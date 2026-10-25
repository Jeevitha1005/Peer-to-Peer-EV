import { Zap } from "lucide-react";
import Link from "next/link";
import { formatWatts } from "@/lib/constants";
import { formatINRShort } from "@/lib/money";
import { listRecentListings, type RecentListingDto } from "@/server/listings/search";

function Chip({ l, hidden }: { l: RecentListingDto; hidden?: boolean }) {
  return (
    <Link
      href={`/listings/${l.id}`}
      tabIndex={hidden ? -1 : undefined}
      aria-hidden={hidden || undefined}
      className="flex w-64 shrink-0 items-center gap-3 rounded-xl border bg-card p-3 card-hover"
    >
      <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border bg-accent text-accent-foreground">
        {l.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
          <img src={l.photoUrl} alt={`Photo of ${l.title}`} className="size-full object-cover" />
        ) : (
          <Zap className="size-5" strokeWidth={1.75} />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-semibold">{l.title}</span>
        <span className="block text-xs text-muted-foreground">
          {l.city} · {formatWatts(l.powerWatts)} · {formatINRShort(l.pricePerHourPaise)}/h
        </span>
      </span>
    </Link>
  );
}

/** "Recently added" marquee (ARCHITECTURE §11). Hidden until there is at least one live listing. */
export async function RecentListings() {
  const listings = await listRecentListings(10);
  if (listings.length === 0) return null;
  return (
    <section aria-label="Recently added chargers" className="border-t py-10">
      <p className="mx-auto max-w-6xl px-4 text-sm font-medium text-muted-foreground sm:px-6">Recently added</p>
      <div className="marquee mt-4 overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_6%,black_94%,transparent)]">
        <div className="animate-marquee flex w-max gap-3 px-4 py-2">
          {listings.map((l) => (
            <Chip key={l.id} l={l} />
          ))}
          {/* Second copy makes the loop seamless; hidden from assistive tech and keyboard. */}
          {listings.map((l) => (
            <Chip key={`copy-${l.id}`} l={l} hidden />
          ))}
        </div>
      </div>
    </section>
  );
}

export function RecentListingsSkeleton() {
  return (
    <div className="border-t py-10" aria-hidden>
      <div className="mx-auto h-4 w-28 max-w-6xl animate-shimmer rounded bg-muted px-4" />
      <div className="mt-4 flex gap-3 overflow-hidden px-4 py-2">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className="h-[74px] w-64 shrink-0 animate-shimmer rounded-xl bg-muted" />
        ))}
      </div>
    </div>
  );
}
