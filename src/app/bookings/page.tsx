import { CalendarX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatusChip } from "@/components/booking/status-chip";
import { EmptyState } from "@/components/empty-state";
import { SiteHeader } from "@/components/site-header";
import { formatINR } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";
import { requirePageRole } from "@/server/auth/guards";
import { listUserBookings } from "@/server/bookings/service";

export const metadata: Metadata = { title: "My bookings · Plugo", description: "Your charging bookings, payments and receipts." };

async function MyBookings() {
  const user = await requirePageRole("USER");
  const bookings = await listUserBookings(user.id);
  if (bookings.length === 0) {
    return (
      <EmptyState
        className="mt-8"
        icon={CalendarX}
        title="No bookings yet"
        body="Choose scooter or car, find a charger near you or in the city you're visiting, and book a slot."
        action={{ href: "/search", label: "Find a charger" }}
      />
    );
  }
  return (
    <ul className="mt-8 space-y-3">
      {bookings.map((b) => (
        <li key={b.id}>
          <Link
            href={`/bookings/${b.id}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5 shadow-sm card-hover"
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold">{b.listingTitle}</span>
              <span className="block text-sm text-muted-foreground">
                {formatSlotRange(b.startAt, b.endAt)} · {b.spot} · {formatINR(b.amountPaise)}
              </span>
            </span>
            <StatusChip status={b.status} />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ListSkeleton() {
  return (
    <div className="mt-8 space-y-3" aria-busy="true" aria-label="Loading bookings">
      {Array.from({ length: 3 }, (_, i) => (
        <div key={i} className="h-20 animate-shimmer rounded-xl bg-muted" />
      ))}
    </div>
  );
}

export default function MyBookingsPage() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10">
        <h1 className="text-3xl font-semibold">My bookings</h1>
        <Suspense fallback={<ListSkeleton />}>
          <MyBookings />
        </Suspense>
      </main>
    </>
  );
}
