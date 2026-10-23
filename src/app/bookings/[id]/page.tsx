import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { SiteHeader } from "@/components/site-header";
import { BOOKING_STATUS } from "@/lib/constants";
import { formatINR } from "@/lib/money";
import { formatDateTime, formatDuration, formatSlotRange } from "@/lib/time";
import { cn } from "@/lib/utils";
import { requirePageRole } from "@/server/auth/guards";
import { getBookingForViewer } from "@/server/bookings/service";

export const metadata: Metadata = { title: "Booking · Jeev" };

type Params = { params: Promise<{ id: string }> };

const TONE = {
  warning: "bg-warning/15 text-warning",
  success: "bg-success/15 text-success",
  muted: "bg-muted text-muted-foreground",
  error: "bg-error/15 text-error",
} as const;

async function BookingSummary({ params }: Params) {
  const user = await requirePageRole();
  const { id } = await params;
  const booking = await getBookingForViewer(user, id);
  if (!booking) notFound();
  const status = BOOKING_STATUS[booking.status];

  return (
    <div className="rounded-xl border bg-card p-6 shadow-sm sm:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="font-mono text-sm text-muted-foreground">{booking.reference}</p>
        <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", TONE[status.tone])}>{status.label}</span>
      </div>
      <h1 className="mt-3 text-2xl font-semibold">
        <Link href={`/listings/${booking.listingId}`} className="hover:text-primary">
          {booking.listingTitle}
        </Link>
      </h1>
      <dl className="mt-6 grid gap-3 text-sm">
        {[
          ["When", formatSlotRange(booking.startAt, booking.endAt)],
          ["Duration", formatDuration(booking.durationMinutes)],
          ["Amount", formatINR(booking.amountPaise)],
          ["Pay to", `${booking.payeeName} · ${booking.payeeVpa}`],
        ].map(([k, v]) => (
          <div key={k} className="grid grid-cols-[96px_1fr] gap-2 border-b pb-3 last:border-0">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="font-medium break-words">{v}</dd>
          </div>
        ))}
      </dl>
      {booking.status === "PENDING_PAYMENT" && (
        <p className="mt-6 rounded-lg bg-warning/10 p-4 text-sm">
          Pay {formatINR(booking.amountPaise)} to {booking.payeeName} by UPI before {formatDateTime(booking.paymentExpiresAt)}. We&apos;ve also emailed you the
          payment details.
        </p>
      )}
    </div>
  );
}

function SummarySkeleton() {
  return <div className="h-80 animate-pulse rounded-xl bg-muted" aria-busy="true" aria-label="Loading booking" />;
}

export default function BookingPage({ params }: Params) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-xl flex-1 px-4 py-10">
        <Suspense fallback={<SummarySkeleton />}>
          <BookingSummary params={params} />
        </Suspense>
      </main>
    </>
  );
}
