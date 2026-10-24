import { ArrowLeft, CalendarDays, Clock, ImageOff, MapPin, Zap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingPanel } from "@/components/booking/booking-panel";
import { MapView } from "@/components/map";
import { SiteHeader } from "@/components/site-header";
import { CONNECTOR_LABEL, WEEKDAYS, type ConnectorName } from "@/lib/constants";
import { formatINRShort } from "@/lib/money";
import { minuteToLabel } from "@/lib/time";
import { getPublicListing } from "@/server/listings/search";

export const metadata: Metadata = { title: "Charger · Jeev" };

type Params = { params: Promise<{ id: string }> };

async function ListingDetail({ params }: Params) {
  const { id } = await params;
  const listing = await getPublicListing(id);
  if (!listing) notFound();

  const [cover, ...rest] = listing.photos;
  const days = WEEKDAYS.filter((w) => listing.openDays.includes(w.day)).map((w) => w.short);

  return (
    <>
      {cover ? (
        <div className="mt-4 grid gap-2 overflow-hidden rounded-xl sm:grid-cols-[2fr_1fr] sm:grid-rows-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- Supabase public URL */}
          <img src={cover.url} alt={cover.altText} className="aspect-[16/10] size-full object-cover sm:row-span-2" />
          {rest.map((p) => (
            // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
            <img key={p.id} src={p.url} alt={p.altText} className="hidden aspect-[16/10] size-full object-cover sm:block" />
          ))}
        </div>
      ) : (
        <div className="mt-4 grid aspect-[21/9] place-items-center rounded-xl bg-muted text-subtle">
          <ImageOff className="size-8" strokeWidth={1.75} aria-label="No photos yet" />
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="min-w-0">
          <h1 className="text-3xl font-semibold">{listing.title}</h1>
          <p className="mt-2 flex items-start gap-1.5 text-muted-foreground">
            <MapPin className="mt-1 size-4 shrink-0" strokeWidth={1.75} /> {listing.city} · exact address shared after your booking is confirmed
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {listing.connectorTypes.map((c) => (
              <span key={c} className="rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
                {CONNECTOR_LABEL[c as ConnectorName] ?? c}
              </span>
            ))}
            <span className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm">
              <Zap className="size-3.5" strokeWidth={1.75} /> {listing.powerWatts / 1000} kW
            </span>
            <span className="rounded-full border px-3 py-1 text-sm font-semibold">{formatINRShort(listing.pricePerHourPaise)}/h</span>
          </div>
          {listing.description && <p className="mt-6 leading-relaxed whitespace-pre-line">{listing.description}</p>}
          <dl className="mt-6 grid gap-3 text-sm sm:grid-cols-2">
            <div className="flex items-center gap-2">
              <Clock className="size-4 text-muted-foreground" strokeWidth={1.75} />
              <dt className="sr-only">Hours</dt>
              <dd>
                {minuteToLabel(listing.openMinute)} – {minuteToLabel(listing.closeMinute)}
              </dd>
            </div>
            <div className="flex items-center gap-2">
              <CalendarDays className="size-4 text-muted-foreground" strokeWidth={1.75} />
              <dt className="sr-only">Open days</dt>
              <dd>{days.length === 7 ? "Every day" : days.join(", ")}</dd>
            </div>
          </dl>
          <div className="mt-6 h-64 overflow-hidden rounded-xl border">
            <MapView
              center={[listing.approxLat, listing.approxLng]}
              zoom={14}
              circle={{ center: [listing.approxLat, listing.approxLng], radiusM: 500 }}
              className="size-full"
            />
          </div>
          <p className="mt-2 text-xs text-muted-foreground">The charger is somewhere inside the circle.</p>
        </div>
        <div className="lg:sticky lg:top-20 lg:self-start">
          <BookingPanel listingId={listing.id} pricePerHourPaise={listing.pricePerHourPaise} />
        </div>
      </div>
    </>
  );
}

function DetailSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading charger">
      <div className="mt-4 aspect-[21/9] animate-shimmer rounded-xl bg-muted" />
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-3">
          <div className="h-8 w-2/3 animate-shimmer rounded-lg bg-muted" />
          <div className="h-4 w-1/2 animate-shimmer rounded bg-muted" />
          <div className="h-24 w-full animate-shimmer rounded-lg bg-muted" />
        </div>
        <div className="h-80 animate-shimmer rounded-xl bg-muted" />
      </div>
    </div>
  );
}

export default function ListingPage({ params }: Params) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
        <Link href="/search" className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" strokeWidth={1.75} /> All chargers
        </Link>
        <Suspense fallback={<DetailSkeleton />}>
          <ListingDetail params={params} />
        </Suspense>
      </main>
    </>
  );
}
