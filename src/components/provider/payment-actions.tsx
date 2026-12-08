"use client";

import { useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { formatINR } from "@/lib/money";

type Done = (status: "CONFIRMED" | "PAYMENT_REJECTED" | "CANCELLED") => void;

/** "Payment received — allow booking" / "Not received" (asks for a reason). ARCHITECTURE §8.4. */
export function PaymentActions({ bookingId, amountPaise, onDone }: { bookingId: string; amountPaise: number; onDone: Done }) {
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function act(kind: "confirm" | "reject") {
    setPending(true);
    setError(null);
    try {
      if (kind === "confirm") {
        await api(`/api/provider/bookings/${bookingId}/confirm-payment`, { method: "POST" });
        toast.success("Payment confirmed. The driver has been emailed the address.");
        onDone("CONFIRMED");
      } else {
        await api(`/api/provider/bookings/${bookingId}/reject-payment`, { body: { reason } });
        toast.success("Marked as not received. The driver has been told.");
        onDone("PAYMENT_REJECTED");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setPending(false);
    }
  }

  if (rejecting) {
    return (
      <div className="space-y-2">
        <Textarea
          rows={2}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={`e.g. No credit of ${formatINR(amountPaise)} with this UTR in my bank app.`}
          aria-label="Reason"
          autoFocus
        />
        <FormError message={error} />
        <div className="flex flex-wrap gap-2">
          <Button variant="destructive" className="h-11 px-4" disabled={pending || reason.trim().length < 3} onClick={() => act("reject")}>
            {pending ? "Saving…" : "Not received — tell the driver"}
          </Button>
          <Button variant="ghost" className="h-11 px-4" disabled={pending} onClick={() => setRejecting(false)}>
            Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <FormError message={error} />
      <div className="flex flex-wrap gap-2">
        <Button className="bg-brand-gradient h-11 px-4 transition-transform duration-150 active:scale-[0.97]" disabled={pending} onClick={() => act("confirm")}>
          {pending ? "Confirming…" : "Payment received — allow booking"}
        </Button>
        <Button variant="outline" className="h-11 px-4" disabled={pending} onClick={() => setRejecting(true)}>
          Payment not received
        </Button>
      </div>
    </div>
  );
}

/** Provider confirms Cash on Arrival was received, marking the booking PAID and COMPLETED. */
export function ConfirmCashButton({ bookingId, amountPaise }: { bookingId: string; amountPaise: number }) {
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  async function confirmCash() {
    setPending(true);
    try {
      await api(`/api/provider/bookings/${bookingId}/confirm-cash`, { method: "POST" });
      setDone(true);
      toast.success(`Confirmed ${formatINR(amountPaise)} cash received.`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not confirm cash payment.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">Paid (Cash)</span>;
  }

  return (
    <Button type="button" size="sm" onClick={confirmCash} disabled={pending} className="bg-brand-gradient h-9 px-3 text-xs text-primary-foreground">
      {pending ? "Saving…" : "Confirm Cash Received"}
    </Button>
  );
}

/** Provider cancels a CONFIRMED booking; the reason is emailed to the driver, who gets refunded on UPI. */
export function ProviderCancel({ bookingId, onDone }: { bookingId: string; onDone: Done }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function cancel() {
    setPending(true);
    setError(null);
    try {
      await api(`/api/bookings/${bookingId}/cancel`, { body: { reason } });
      toast.success("Booking cancelled. Please refund the driver on UPI.");
      onDone("CANCELLED");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't cancel. Please try again.");
      setPending(false);
    }
  }

  if (!open) {
    return (
      <Button variant="ghost" className="h-11 px-3 text-muted-foreground" onClick={() => setOpen(true)}>
        Cancel booking
      </Button>
    );
  }
  return (
    <div className="w-full space-y-2">
      <Textarea rows={2} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you cancelling? The driver sees this." aria-label="Cancel reason" autoFocus />
      <p className="text-xs text-muted-foreground">You&apos;ll need to refund the driver yourself on UPI.</p>
      <FormError message={error} />
      <div className="flex gap-2">
        <Button variant="destructive" className="h-11 px-4" disabled={pending || reason.trim().length < 3} onClick={cancel}>
          {pending ? "Cancelling…" : "Cancel and notify driver"}
        </Button>
        <Button variant="ghost" className="h-11 px-4" disabled={pending} onClick={() => setOpen(false)}>
          Keep booking
        </Button>
      </div>
    </div>
  );
}
