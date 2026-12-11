import { ArrowRight, CalendarClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { EmptyState } from "@/components/empty-state";
import { CountUp } from "@/components/provider/count-up";
import { ConfirmCashButton } from "@/components/provider/payment-actions";
import { PaymentsToCheck } from "@/components/provider/payments-to-check";
import { formatINR } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";
import { requirePageRole } from "@/server/auth/guards";
import { listProviderBookings, listUpcomingProviderBookings, providerSummary } from "@/server/bookings/provider";

export const metadata: Metadata = { title: "Dashboard · Plugo", description: "Payments to check, upcoming bookings and this month's earnings." };

async function Dashboard() {
  const user = await requirePageRole("PROVIDER");
  const [summary, toCheck, upcoming] = await Promise.all([
    providerSummary(user.id),
    listProviderBookings(user.id, "PENDING_VERIFICATION"),
    listUpcomingProviderBookings(user.id),
  ]);

  const stats = [
    { label: "Payments to check", value: summary.paymentsToCheck, money: false },
    { label: "Today's bookings", value: summary.todayBookings, money: false },
    { label: "Today's earnings", value: summary.todayEarningsPaise, money: true },
    { label: "Confirmed this month", value: summary.confirmedThisMonthPaise, money: true },
  ];

  return (
    <>
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-xl border bg-card p-5 shadow-sm">
            <p className="text-sm text-muted-foreground">{s.label}</p>
            <p className="mt-1 font-heading text-2xl font-semibold tabular-nums sm:text-3xl">
              <CountUp value={s.value} money={s.money} />
            </p>
          </div>
        ))}
      </div>

      <section className="mt-10">
        <h2 className="text-xl font-semibold">Payments to check</h2>
        <p className="mt-1 mb-4 text-sm text-muted-foreground">Bookings confirm automatically when your bank&apos;s credit email matches. Otherwise, check and confirm here.</p>
        <PaymentsToCheck items={toCheck} />
      </section>

      <section className="mt-10">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-semibold">Upcoming bookings</h2>
          <Link href="/provider/bookings" className="inline-flex h-11 items-center gap-1 text-sm font-medium text-primary">
            All bookings <ArrowRight className="size-4" strokeWidth={1.75} />
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <EmptyState
            className="mt-4"
            icon={CalendarClock}
            title="No confirmed bookings coming up"
            body="Live listings with clear photos and a full address get booked more. Check yours are complete."
            action={{ href: "/provider/listings", label: "View your listings" }}
          />
        ) : (
          <ul className="mt-4 divide-y rounded-xl border bg-card">
            {upcoming.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-muted/50">
                <Link href={`/bookings/${b.id}`} className="min-w-0 flex-1">
                  <span className="font-medium">{b.userName}</span>
                  <span className="block text-sm text-muted-foreground">
                    {b.listingTitle} · {b.spot} · {formatSlotRange(b.startAt, b.endAt)}
                  </span>
                </Link>
                <div className="flex items-center gap-3">
                  {b.paymentMethod === "CASH" && b.paymentStatus === "CASH_ON_ARRIVAL" ? (
                    <>
                      <span className="rounded-full bg-warning/15 px-2.5 py-1 text-xs font-semibold text-warning">
                        Cash to Collect: {formatINR(b.amountPaise)}
                      </span>
                      <ConfirmCashButton bookingId={b.id} amountPaise={b.amountPaise} />
                    </>
                  ) : (
                    <span className="font-semibold">{formatINR(b.amountPaise)}</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading dashboard">
      <div className="mt-8 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 animate-shimmer rounded-xl bg-muted" />
        ))}
      </div>
      <div className="mt-10 h-40 animate-shimmer rounded-xl bg-muted" />
    </div>
  );
}

export default function ProviderHomePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Dashboard</h1>
      <Suspense fallback={<DashboardSkeleton />}>
        <Dashboard />
      </Suspense>
    </main>
  );
}
