import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { WizardSkeleton } from "@/components/coming-soon";
import { ListingWizard } from "@/components/provider/listing-wizard";
import { requirePageRole } from "@/server/auth/guards";
import { env } from "@/server/env";
import { getOwnedListing } from "@/server/listings/service";

export const metadata: Metadata = { title: "Edit listing · Plugo", description: "Update your charger's details, address, price and photos." };

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ step?: string }> };

async function EditListing({ params, searchParams }: Props) {
  const user = await requirePageRole("PROVIDER");
  const [{ id }, { step }] = await Promise.all([params, searchParams]);
  const listing = await getOwnedListing(user.id, id);
  if (!listing) notFound();
  // ?step= comes from the "Add address and photos" banner: open the first missing step.
  const initialStep = Math.min(Math.max(Number(step) || 0, 0), 4);
  return (
    <ListingWizard
      listing={listing}
      initialStep={initialStep}
      defaultCenter={{ lat: env.SEED_CENTER_LAT, lng: env.SEED_CENTER_LNG }}
      defaultCity={user.city ?? ""}
    />
  );
}

export default function EditListingPage(props: Props) {
  return (
    <main className="w-full flex-1 px-4 py-10 sm:px-6">
      <h1 className="mx-auto mb-6 max-w-3xl text-3xl font-semibold">Edit listing</h1>
      <Suspense fallback={<WizardSkeleton />}>
        <EditListing {...props} />
      </Suspense>
    </main>
  );
}
