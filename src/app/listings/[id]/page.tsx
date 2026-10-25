import { ArrowLeft, Bike, CalendarDays, Car, Clock, ImageOff, MapPin, Zap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingPanel } from "@/components/booking/booking-panel";
import { TrustPanel } from "@/components/booking/trust-panel";
import { MapView } from "@/components/map";
import { SiteHeader } from "@/components/site-header";
import { CONNECTOR_LABEL, formatWatts, PHOTO_KIND_LABEL, WEEKDAYS, type ConnectorName } from "@/lib/constants";
import { formatINRShort } from "@/lib/money";
import { minuteToLabel } from "@/lib/time";
import { getListingWithProvider } from "@/server/listings/search";
import { getProviderTrust } from "@/server/listings/trust";

export const metadata: Metadata = { title: "Charger · Plugo", description: "Photos, sockets, price and free slots for this EV charger. Book and pay the owner by UPI." };

type Params = { params: Promise<{ id: string }> };

async function ListingDetail({ params }: Params) {
  const { id } = await params;
  const found = await getListingWithProvider(id);
  if (!found) notFound();
  const { listing, providerId } = found;
  const trust = await getProviderTrust(listing, providerId);

  const days = WEEKDAYS.filter((w) => listing.openDays.includes(w.day)).map((w) => w.short);
  const locality = [listing.city, [listing.state, listing.pincode].filter(Boolean).join(" ")].filter(Boolean).join(", ");

  return (
    <>
      {listing.photos.length > 0 ? (
        <div className="no-scrollbar -mx-4 mt-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          {listing.photos.map((p, i) => (
            <figure key={p.id} className="relative w-[85%] shrink-0 snap-start overflow-hidden rounded-xl border bg-muted sm:w-[calc(50%-4px)] lg:w-[calc(33.333%-6px)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- Supabase public URL */}
              <img src={p.url} alt={p.altText} className="aspect-[4/3] size-full object-cover" loading={i < 2 ? "eager" : "lazy"} />
              <figcaption className="absolute bottom-2 left-2 rounded-full bg-card/90 px-2.5 py-1 text-xs font-medium backdrop-blur">
                {PHOTO_KIND_LABEL[p.kind]}
              </figcaption>
            </figure>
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
            <MapPin className="mt-1 size-4 shrink-0" strokeWidth={1.75} /> {locality} · full address and exact location shared once your payment is verified
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {listing.scooterPoints > 0 && (
              <span className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
                <Bike className="size-3.5" strokeWidth={1.75} /> {listing.scooterPoints} scooter {listing.scooterPoints === 1 ? "point" : "points"}
              </span>
            )}
            {listing.carSockets > 0 && (
              <span className="flex items-center gap-1.5 rounded-full bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
                <Car className="size-3.5" strokeWidth={1.75} /> {listing.carSockets} car {listing.carSockets === 1 ? "socket" : "sockets"}
              </span>
            )}
            {listing.carSockets > 0 &&
              listing.connectorTypes.map((c) => (
                <span key={c} className="rounded-full border px-3 py-1 text-sm">
                  {CONNECTOR_LABEL[c as ConnectorName] ?? c}
                </span>
              ))}
            <span className="flex items-center gap-1 rounded-full border px-3 py-1 text-sm">
              <Zap className="size-3.5" strokeWidth={1.75} /> {formatWatts(listing.powerWatts)} total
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

          <div className="mt-8">
            <TrustPanel trust={trust} />
          </div>

          <div className="mt-8 h-64 overflow-hidden rounded-xl border">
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
          {listing.bookable ? (
            <BookingPanel
              listingId={listing.id}
              pricePerHourPaise={listing.pricePerHourPaise}
              carSockets={listing.carSockets}
              scooterPoints={listing.scooterPoints}
            />
          ) : (
            <div className="rounded-xl border border-warning/40 bg-warning/10 p-5 text-sm">
              <p className="font-semibold">Not taking bookings right now</p>
              <p className="mt-1 text-muted-foreground">The provider is updating this charger&apos;s address and photos. Find another charger nearby.</p>
              <Link href="/search" className="mt-3 inline-flex h-11 items-center font-medium text-primary">
                Back to search
              </Link>
            </div>
          )}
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
