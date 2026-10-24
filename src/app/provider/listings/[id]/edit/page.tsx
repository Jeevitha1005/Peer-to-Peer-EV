import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/coming-soon";
import { ListingWizard } from "@/components/provider/listing-wizard";
import { requirePageRole } from "@/server/auth/guards";
import { env } from "@/server/env";
import { getOwnedListing } from "@/server/listings/service";

export const metadata: Metadata = { title: "Edit listing · Plugo" };

async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  const user = await requirePageRole("PROVIDER");
  const { id } = await params;
  const listing = await getOwnedListing(user.id, id);
  if (!listing) notFound();
  return <ListingWizard listing={listing} defaultCenter={{ lat: env.SEED_CENTER_LAT, lng: env.SEED_CENTER_LNG }} defaultCity={user.city ?? ""} />;
}

export default function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="w-full flex-1 px-4 py-10 sm:px-6">
      <h1 className="mx-auto mb-6 max-w-3xl text-3xl font-semibold">Edit listing</h1>
      <Suspense fallback={<PageSkeleton />}>
        <EditListing params={params} />
      </Suspense>
    </main>
  );
}
