import type { Metadata } from "next";
import { Suspense } from "react";
import { SearchView } from "@/components/search/search-view";
import { SiteHeader } from "@/components/site-header";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "Find a charger · Plugo", description: "Find EV chargers for your scooter or car near you or in another city, and book by the half hour." };

function SearchSkeleton() {
  return (
    <div className="mx-auto w-full max-w-md flex-1 space-y-4 px-4 py-16" aria-busy="true" aria-label="Loading search">
      <div className="h-8 w-2/3 animate-shimmer rounded-lg bg-muted" />
      <div className="grid grid-cols-2 gap-3">
        <div className="h-24 animate-shimmer rounded-xl bg-muted" />
        <div className="h-24 animate-shimmer rounded-xl bg-muted" />
      </div>
    </div>
  );
}

export default function SearchPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <h1 className="sr-only">Find a charger for your scooter or car</h1>
        {/* SearchView reads ?vehicle= from the URL, which needs a Suspense boundary under Cache Components. */}
        <Suspense fallback={<SearchSkeleton />}>
          <SearchView defaultCenter={{ lat: env.SEED_CENTER_LAT, lng: env.SEED_CENTER_LNG }} />
        </Suspense>
      </main>
    </>
  );
}
