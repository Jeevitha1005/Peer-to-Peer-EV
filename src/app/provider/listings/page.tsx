import { MapPinPlus, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ListingCard } from "@/components/provider/listing-card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { requirePageRole } from "@/server/auth/guards";
import { AppError } from "@/server/errors";
import { listProviderListings } from "@/server/listings/service";

export const metadata: Metadata = { title: "Your listings · Plugo", description: "Your chargers on Plugo and whether they are live." };

const addClass = cn(buttonVariants(), "bg-brand-gradient h-11 px-5 transition-transform duration-150 hover:opacity-95 active:scale-[0.97]");

async function Listings() {
  const user = await requirePageRole("PROVIDER");
  let listings;
  try {
    listings = await listProviderListings(user.id);
  } catch (err) {
    // A slow/unreachable DB right after publishing shouldn't throw the provider onto the generic error page.
    if (!(err instanceof AppError)) throw err;
    return (
      <div className="mt-10 rounded-xl border border-dashed px-6 py-12 text-center">
        <p className="font-medium">{err.message}</p>
        <Link href="/provider/listings" className={cn(buttonVariants({ variant: "outline" }), "mt-4 h-11 px-4")}>
          Try again
        </Link>
      </div>
    );
  }
  if (listings.length === 0) {
    return (
      <div className="mt-10 flex flex-col items-center rounded-xl border border-dashed px-6 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-accent text-accent-foreground">
          <MapPinPlus className="size-6" strokeWidth={1.75} />
        </span>
        <h2 className="mt-4 text-xl font-semibold">No listings yet</h2>
        <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">Add your charger or parking spot. It takes about two minutes.</p>
        <Link href="/provider/listings/new" className={cn(addClass, "mt-6")}>
          <Plus strokeWidth={1.75} /> Add your first listing
        </Link>
      </div>
    );
  }
  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {listings.map((l) => (
        <ListingCard key={l.id} listing={l} />
      ))}
    </div>
  );
}

function ListingsSkeleton() {
  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading listings">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="overflow-hidden rounded-xl border bg-card">
          <div className="aspect-[16/9] animate-shimmer bg-muted" />
          <div className="space-y-3 p-5">
            <div className="h-5 w-2/3 animate-shimmer rounded bg-muted" />
            <div className="h-4 w-1/2 animate-shimmer rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ProviderListingsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-semibold">Your listings</h1>
          <p className="mt-1.5 text-muted-foreground">Only live listings appear in search.</p>
        </div>
        <Link href="/provider/listings/new" className={addClass}>
          <Plus strokeWidth={1.75} /> Add listing
        </Link>
      </div>
      <Suspense fallback={<ListingsSkeleton />}>
        <Listings />
      </Suspense>
    </main>
  );
}
