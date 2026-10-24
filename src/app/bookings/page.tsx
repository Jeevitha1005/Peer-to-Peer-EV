import { CalendarX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { StatusChip } from "@/components/booking/status-chip";
import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { formatINR } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";
import { cn } from "@/lib/utils";
import { requirePageRole } from "@/server/auth/guards";
import { listUserBookings } from "@/server/bookings/service";

export const metadata: Metadata = { title: "My bookings · Jeev" };

async function MyBookings() {
  const user = await requirePageRole("USER");
  const bookings = await listUserBookings(user.id);
  if (bookings.length === 0) {
    return (
      <div className="mt-8 flex flex-col items-center rounded-xl border border-dashed px-6 py-16 text-center">
        <CalendarX className="size-8 text-subtle" strokeWidth={1.75} />
        <p className="mt-3 font-medium">No bookings yet</p>
        <p className="mt-1 text-sm text-muted-foreground">Find a charger near you and book a slot.</p>
        <Link href="/search" className={cn(buttonVariants(), "bg-brand-gradient mt-5 h-11 px-5")}>
          Find a charger
        </Link>
      </div>
    );
  }
  return (
    <ul className="mt-8 space-y-3">
      {bookings.map((b) => (
        <li key={b.id}>
          <Link
            href={`/bookings/${b.id}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-5 transition duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-foreground/5"
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold">{b.listingTitle}</span>
              <span className="block text-sm text-muted-foreground">
                {formatSlotRange(b.startAt, b.endAt)} · {formatINR(b.amountPaise)}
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
        <div key={i} className="h-20 animate-pulse rounded-xl bg-muted" />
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
