import type { Metadata } from "next";
import { SearchView } from "@/components/search/search-view";
import { SiteHeader } from "@/components/site-header";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "Find a charger · Jeev" };

export default function SearchPage() {
  return (
    <>
      <SiteHeader />
      <main className="flex flex-1 flex-col">
        <h1 className="sr-only">Find a charger near you</h1>
        <SearchView defaultCenter={{ lat: env.SEED_CENTER_LAT, lng: env.SEED_CENTER_LNG }} />
      </main>
    </>
  );
}
