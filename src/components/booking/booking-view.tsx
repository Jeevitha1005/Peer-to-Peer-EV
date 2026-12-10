"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { ConfirmedPanel } from "@/components/booking/confirmed-panel";
import { PayPanel } from "@/components/booking/pay-panel";
import { ReportSheet } from "@/components/booking/report-sheet";
import { ReviewForm } from "@/components/booking/review-form";
import { StatusChip } from "@/components/booking/status-chip";
import { VerifyingPanel } from "@/components/booking/verifying-panel";
import { PaymentActions, ProviderCancel } from "@/components/provider/payment-actions";
import { Button } from "@/components/ui/button";
import { api, toastApiError } from "@/lib/api";
import { BOOKING_STATUS, PAYEE_MISMATCH_CANCEL_REASON, REPORT_REASON_LABEL, REPORT_STATUS_LABEL, type ReportReasonName } from "@/lib/constants";
import { formatINR } from "@/lib/money";
import { formatDateTime, formatDuration, formatSlotRange } from "@/lib/time";
import type { BookingViewDto } from "@/server/bookings/service";

const POLL_MS = 5000;
const SLOW_POLL_MS = 15_000;
const SLOW_AFTER_MS = 10 * 60_000;
const LIVE = new Set(["PENDING_PAYMENT", "PENDING_VERIFICATION"]);

const ENDED_COPY: Partial<Record<BookingViewDto["status"], string>> = {
  EXPIRED: "This booking expired and the slot was released. You can book again from the charger's page.",
  CANCELLED: "This booking was cancelled.",
  PAYMENT_REJECTED: "The provider says the payment didn't reach them, so the booking wasn't confirmed. If you did pay, email them your UTR and a screenshot.",
};

export function BookingView({ initial }: { initial: BookingViewDto }) {
  const [booking, setBooking] = useState(initial);
  const [celebrate, setCelebrate] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const lastStatus = useRef(initial.status);

  const apply = useCallback((next: BookingViewDto) => {
    if (next.status === "CONFIRMED" && lastStatus.current !== "CONFIRMED") setCelebrate(true);
    lastStatus.current = next.status;
    setBooking(next);
  }, []);

  const refresh = useCallback(async () => {
    try {
      apply(await api<BookingViewDto>(`/api/bookings/${booking.id}`));
    } catch {
      // Polling is best-effort; the next tick tries again.
    }
  }, [apply, booking.id]);

  // Poll every 5 s while the tab is visible; pause when hidden, refresh at once on return; after 10 min slow to 15 s.
  const openedAt = useRef<number | null>(null);
  useEffect(() => {
    if (!LIVE.has(booking.status)) return;
    openedAt.current ??= Date.now();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const schedule = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (document.visibilityState !== "visible") return;
      const slow = Date.now() - (openedAt.current ?? Date.now()) > SLOW_AFTER_MS;
      timer = setTimeout(async () => {
        await refresh();
        schedule();
      }, slow ? SLOW_POLL_MS : POLL_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
      schedule();
    };
    schedule();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [booking.status, refresh]);

  async function cancelUnpaid() {
    setCancelling(true);
    try {
      apply(await api<BookingViewDto>(`/api/bookings/${booking.id}/cancel`, { body: {} }));
      toast.success("Booking cancelled.");
    } catch (err) {
      toastApiError(err, "Couldn't cancel. Please try again.");
    } finally {
      setCancelling(false);
    }
  }

  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReasonName | null>(null);

  /** "Name doesn't match? Don't pay — report it": cancel the unpaid booking, then open the report with that reason. */
  async function payeeMismatch() {
    setCancelling(true);
    try {
      apply(await api<BookingViewDto>(`/api/bookings/${booking.id}/cancel`, { body: { reason: PAYEE_MISMATCH_CANCEL_REASON } }));
      toast.success("Booking cancelled. You haven't paid anything.");
      setReportReason("PAYEE_NAME_MISMATCH");
      setReportOpen(true);
    } catch (err) {
      toastApiError(err, "Couldn't cancel. Please try again.");
    } finally {
      setCancelling(false);
    }
  }

  function onReported(next: BookingViewDto) {
    apply(next);
    setReportOpen(false);
  }

  const isUser = booking.viewer === "USER";
  const isProvider = booking.viewer === "PROVIDER";

  return (
    <div className="space-y-6">
      <div className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="font-mono text-sm text-muted-foreground">{booking.reference}</p>
          <StatusChip status={booking.status} />
        </div>
        <h1 className="mt-3 text-2xl font-semibold">
          <Link href={`/listings/${booking.listingId}`} className="hover:text-primary">
            {booking.listingTitle}
          </Link>
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {formatSlotRange(booking.startAt, booking.endAt)} · {formatDuration(booking.durationMinutes)} · {formatINR(booking.amountPaise)} · {booking.spot}
        </p>

        <div className="mt-6">
          {booking.status === "PENDING_PAYMENT" && booking.paymentMethod !== "CASH" && isUser && (
            <PayPanel booking={booking} onChange={apply} onExpire={refresh} onPayeeMismatch={payeeMismatch} busy={cancelling} />
          )}
          {booking.status === "PENDING_PAYMENT" && !isUser && (
            <p className="rounded-lg bg-warning/10 p-4 text-sm">
              Waiting for {booking.userName} to pay {formatINR(booking.amountPaise)} and submit the UTR (until {formatDateTime(booking.paymentExpiresAt)}).
            </p>
          )}

          {booking.status === "PENDING_VERIFICATION" && (
            <>
              <VerifyingPanel utr={booking.payment?.utr ?? null} />
              {isProvider && booking.payment && (
                <div className="mt-2 rounded-lg border p-4">
                  <p className="text-sm">
                    {booking.userName} says they paid {formatINR(booking.amountPaise)}. Check your bank SMS or app for UTR{" "}
                    <span className="font-mono font-semibold">{booking.payment.utr}</span>.
                  </p>
                  <div className="mt-3">
                    <PaymentActions bookingId={booking.id} amountPaise={booking.amountPaise} onDone={() => void refresh()} />
                  </div>
                </div>
              )}
            </>
          )}

          {(booking.status === "CONFIRMED" || booking.status === "COMPLETED") && <ConfirmedPanel booking={booking} celebrate={celebrate} />}
          {booking.canReview && (
            <div className="mt-6">
              <ReviewForm bookingId={booking.id} onDone={apply} />
            </div>
          )}
          {booking.review && (
            <p className="mt-6 rounded-lg bg-muted p-4 text-sm">
              {isUser ? "You rated this booking" : "The driver rated this booking"} {booking.review.rating}/5
              {booking.review.comment ? `: “${booking.review.comment}”` : "."}
            </p>
          )}

          {ENDED_COPY[booking.status] && (
            <div className="rounded-lg bg-muted p-4 text-sm">
              <p>{ENDED_COPY[booking.status]}</p>
              {booking.cancelReason && <p className="mt-2 text-muted-foreground">Reason: {booking.cancelReason}</p>}
              {booking.status === "CANCELLED" && booking.cancelledBy === "PROVIDER" && (
                <p className="mt-2 text-muted-foreground">The provider will refund {formatINR(booking.amountPaise)} to you directly on UPI.</p>
              )}
            </div>
          )}
        </div>

        {booking.status === "PENDING_PAYMENT" && isUser && (
          <div className="mt-4 flex justify-center">
            <Button variant="ghost" className="h-11 px-4 text-muted-foreground" onClick={cancelUnpaid} disabled={cancelling}>
              {cancelling ? "Cancelling…" : "Cancel this booking"}
            </Button>
          </div>
        )}
        {booking.status === "CONFIRMED" && isProvider && (
          <div className="mt-4 flex justify-center">
            <ProviderCancel bookingId={booking.id} onDone={() => void refresh()} />
          </div>
        )}

        {booking.report && (
          <p className="mt-6 text-center text-sm text-muted-foreground">
            You reported: {REPORT_REASON_LABEL[booking.report.reason].toLowerCase()} · {REPORT_STATUS_LABEL[booking.report.status]}
          </p>
        )}
        {booking.reportableReasons.length > 0 && (
          <div className="mt-4 flex justify-center">
            <Button
              variant="ghost"
              className="h-11 px-4 text-muted-foreground"
              onClick={() => {
                setReportReason(null);
                setReportOpen(true);
              }}
            >
              Report a problem
            </Button>
          </div>
        )}
        <ReportSheet
          bookingId={booking.id}
          reasons={booking.reportableReasons}
          initialReason={reportReason}
          open={reportOpen && booking.reportableReasons.length > 0}
          onOpenChange={setReportOpen}
          onDone={onReported}
        />
      </div>

      <section className="rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <h2 className="font-semibold">Timeline</h2>
        <ol className="mt-4 space-y-4 border-l pl-5">
          {booking.events.map((e, i) => (
            <li key={`${e.createdAt}-${i}`} className="relative">
              <span className="absolute top-1.5 -left-[25px] size-2.5 rounded-full bg-primary ring-4 ring-card" />
              <p className="text-sm font-medium">{BOOKING_STATUS[e.toStatus].label}</p>
              <p className="text-xs text-muted-foreground">
                {formatDateTime(e.createdAt)} · {e.actorType === "SYSTEM" ? "Plugo" : e.actorType === "USER" ? "Driver" : "Provider"}
                {e.reason ? ` · ${e.reason}` : ""}
              </p>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
