import type { Metadata } from "next";
import { Suspense } from "react";
import { WizardSkeleton } from "@/components/coming-soon";
import { ListingWizard } from "@/components/provider/listing-wizard";
import { requirePageRole } from "@/server/auth/guards";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "New listing · Plugo", description: "List your EV charger: sockets, full address, price and photos." };

async function NewListing() {
  const user = await requirePageRole("PROVIDER");
  return <ListingWizard defaultCenter={{ lat: env.SEED_CENTER_LAT, lng: env.SEED_CENTER_LNG }} defaultCity={user.city ?? ""} />;
}

export default function NewListingPage() {
  return (
    <main className="w-full flex-1 px-4 py-10 sm:px-6">
      <h1 className="mx-auto mb-6 max-w-3xl text-3xl font-semibold">Add a listing</h1>
      <Suspense fallback={<WizardSkeleton />}>
        <NewListing />
      </Suspense>
    </main>
  );
}
