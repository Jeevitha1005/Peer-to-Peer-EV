"use client";

import { CalendarX } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { StatusChip } from "@/components/booking/status-chip";
import { EmptyState } from "@/components/empty-state";
import { PaymentActions, ProviderCancel } from "@/components/provider/payment-actions";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { BOOKING_STATUS, type BookingStatusName } from "@/lib/constants";
import { formatINR } from "@/lib/money";
import { formatSlotRange } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ProviderBookingDto } from "@/server/bookings/provider";

const FILTERS: (BookingStatusName | null)[] = [null, "PENDING_VERIFICATION", "CONFIRMED", "PENDING_PAYMENT", "COMPLETED", "CANCELLED", "PAYMENT_REJECTED", "EXPIRED"];

export function ProviderBookings() {
  const [status, setStatus] = useState<BookingStatusName | null>(null);
  const [rows, setRows] = useState<ProviderBookingDto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const seq = useRef(0);

  // Only the newest request may update the list (fast filter clicks can resolve out of order).
  useEffect(() => {
    const id = ++seq.current;
    api<ProviderBookingDto[]>(`/api/provider/bookings${status ? `?status=${status}` : ""}`).then(
      (data) => id === seq.current && setRows(data),
      () => id === seq.current && setFailed(true),
    );
  }, [status, reloadKey]);

  function load() {
    setRows(null);
    setFailed(false);
    setReloadKey((k) => k + 1);
  }

  function pickStatus(next: BookingStatusName | null) {
    if (next === status) return;
    setRows(null);
    setFailed(false);
    setStatus(next);
  }

  return (
    <>
      <div className="no-scrollbar -mx-1 mt-6 flex gap-2 overflow-x-auto px-1 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f ?? "ALL"}
            type="button"
            aria-pressed={status === f}
            onClick={() => pickStatus(f)}
            className={cn(
              "h-11 shrink-0 rounded-full border px-4 text-sm font-medium transition-colors",
              status === f ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {f ? BOOKING_STATUS[f].label : "All"}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {failed ? (
          <div className="rounded-xl border border-dashed p-8 text-center">
            <p className="font-medium">Couldn&apos;t load bookings.</p>
            <p className="mt-1 text-sm text-muted-foreground">Check your connection, then try again.</p>
            <Button variant="outline" className="mt-3 h-11 px-4" onClick={load}>
              Try again
            </Button>
          </div>
        ) : rows === null ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading bookings">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-24 animate-shimmer rounded-xl bg-muted" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CalendarX}
            title={status ? `No bookings marked "${BOOKING_STATUS[status].label}"` : "No bookings yet"}
            body={status ? "Try another filter, or show every booking." : "When drivers book your chargers, their bookings and payments show up here."}
            action={
              status ? (
                <Button variant="outline" className="h-11 px-5" onClick={() => pickStatus(null)}>
                  Show all bookings
                </Button>
              ) : (
                { href: "/provider/listings", label: "View your listings" }
              )
            }
          />
        ) : (
          <ul className="space-y-3">
            {rows.map((b) => (
              <li key={b.id} className="rounded-xl border bg-card p-5 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/bookings/${b.id}`} className="font-semibold hover:text-primary">
                      {b.userName} · {formatINR(b.amountPaise)}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {b.reference} · {b.listingTitle} · {b.spot} · {formatSlotRange(b.startAt, b.endAt)}
                    </p>
                    {b.utr && <p className="mt-1 text-xs text-muted-foreground">UTR <span className="font-mono">{b.utr}</span></p>}
                    {b.cancelReason && <p className="mt-1 text-xs text-muted-foreground">Reason: {b.cancelReason}</p>}
                  </div>
                  <StatusChip status={b.status} />
                </div>
                {b.status === "PENDING_VERIFICATION" && (
                  <div className="mt-3">
                    <PaymentActions bookingId={b.id} amountPaise={b.amountPaise} onDone={load} />
                  </div>
                )}
                {b.cancellable && (
                  <div className="mt-2">
                    <ProviderCancel bookingId={b.id} onDone={load} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
