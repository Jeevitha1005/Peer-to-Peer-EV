import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BookingView } from "@/components/booking/booking-view";
import { SiteHeader } from "@/components/site-header";
import { requirePageRole } from "@/server/auth/guards";
import { getBookingForViewer } from "@/server/bookings/service";

export const metadata: Metadata = { title: "Booking · Plugo", description: "Pay by UPI, track verification and see where to charge." };

type Params = { params: Promise<{ id: string }> };

async function Booking({ params }: Params) {
  const user = await requirePageRole();
  const { id } = await params;
  const booking = await getBookingForViewer(user, id);
  if (!booking) notFound();
  return <BookingView initial={booking} />;
}

function BookingSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading booking">
      <div className="h-96 animate-shimmer rounded-xl bg-muted" />
      <div className="h-40 animate-shimmer rounded-xl bg-muted" />
    </div>
  );
}

export default function BookingPage({ params }: Params) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-10">
        <Suspense fallback={<BookingSkeleton />}>
          <Booking params={params} />
        </Suspense>
      </main>
    </>
  );
}
