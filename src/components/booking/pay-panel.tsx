"use client";

import { Banknote, CheckCircle2, Copy, ShieldCheck, Smartphone } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { CountdownRing } from "@/components/booking/countdown-ring";
import { UtrForm } from "@/components/booking/utr-form";
import { Button } from "@/components/ui/button";
import { formatINRShort } from "@/lib/money";
import { upiPayLink } from "@/lib/upi";
import type { BookingViewDto } from "@/server/bookings/service";

type Props = {
  booking: BookingViewDto;
  onChange: (b: BookingViewDto) => void;
  onExpire: () => void;
  /** Cancels this unpaid booking and opens the report sheet with PAYEE_NAME_MISMATCH. */
  onPayeeMismatch: () => void;
  busy: boolean;
};

export function PayPanel({ booking, onChange, onExpire, onPayeeMismatch, busy }: Props) {
  const link = upiPayLink({ vpa: booking.payeeVpa, name: booking.payeeName, amountPaise: booking.amountPaise, reference: booking.reference });
  const [qr, setQr] = useState<string | null>(null);
  const [method, setMethod] = useState<"UPI" | "CASH">("UPI");
  const [cashConfirmed, setCashConfirmed] = useState(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem(`plugo_cash_booking_${booking.id}`) === "true";
  });

  useEffect(() => {
    QRCode.toDataURL(link, { margin: 1, width: 240, errorCorrectionLevel: "M" })
      .then(setQr)
      .catch(() => setQr(null));
  }, [link]);

  function confirmCashIntent() {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(`plugo_cash_booking_${booking.id}`, "true");
    }
    setCashConfirmed(true);
    toast.success(`Cash payment selected. Show reference ${booking.reference} at the charger.`);
  }

  async function copyVpa() {
    try {
      await navigator.clipboard.writeText(booking.payeeVpa);
      toast.success("UPI ID copied.");
    } catch {
      toast.error("Couldn't copy. Select the UPI ID and copy it by hand.");
    }
  }

  const amount = formatINRShort(booking.amountPaise);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <CountdownRing endsAt={booking.paymentExpiresAt} startedAt={booking.createdAt} serverNow={booking.serverNow} onExpire={onExpire} />
        <div>
          <p className="text-sm text-muted-foreground">Pay within the time shown to hold your slot</p>
          <p className="mt-1 font-heading text-3xl font-semibold">{amount}</p>
          <p className="text-sm">
            to <span className="font-medium">{booking.payeeName}</span>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl border bg-muted/40 p-1" role="tablist" aria-label="Payment method">
        <button
          type="button"
          role="tab"
          aria-selected={method === "UPI"}
          onClick={() => setMethod("UPI")}
          className={`flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors ${
            method === "UPI" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Smartphone className="size-4" strokeWidth={1.75} />
          Pay via UPI
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={method === "CASH"}
          onClick={() => setMethod("CASH")}
          className={`flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-medium transition-colors ${
            method === "CASH" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          <Banknote className="size-4" strokeWidth={1.75} />
          Cash at Charger
        </button>
      </div>

      {method === "CASH" ? (
        <div className="space-y-4 rounded-xl border bg-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold">Pay Cash Directly to Host</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                Pay <strong className="text-foreground">{amount}</strong> in cash directly to{" "}
                <strong className="text-foreground">{booking.payeeName}</strong> when you arrive at the charger.
              </p>
            </div>
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
              Ref: {booking.reference}
            </span>
          </div>

          <div className="rounded-lg border bg-muted/40 p-3.5 text-sm space-y-1.5">
            <p className="font-medium text-foreground">Cash Payment Instructions:</p>
            <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
              <li>Show your booking reference <code className="font-mono font-semibold text-foreground">{booking.reference}</code> to the charger host.</li>
              <li>Hand over the exact amount due ({amount}) before plugging in.</li>
              <li>The host will confirm your booking from their Provider Dashboard.</li>
            </ul>
          </div>

          {cashConfirmed ? (
            <div className="flex items-center gap-2.5 rounded-lg border border-primary/30 bg-accent p-3.5 text-sm text-accent-foreground">
              <CheckCircle2 className="size-5 shrink-0 text-primary" strokeWidth={1.75} />
              <span>
                <strong>Cash payment selected.</strong> Pay {amount} at the charger and show reference{" "}
                <strong className="font-mono">{booking.reference}</strong>.
              </span>
            </div>
          ) : (
            <Button type="button" onClick={confirmCashIntent} className="bg-brand-gradient h-11 w-full text-primary-foreground hover:opacity-95">
              Confirm Cash Payment ({amount})
            </Button>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-[auto_1fr] sm:items-center">
        <div className="mx-auto hidden rounded-xl border bg-white p-2 sm:block">
          {qr ? (
            // eslint-disable-next-line @next/next/no-img-element -- data URL
            <img src={qr} alt={`UPI QR code to pay ${amount} to ${booking.payeeName}`} className="size-44" />
          ) : (
            <div className="size-44 animate-shimmer rounded-lg bg-muted" />
          )}
          <p className="pb-1 text-center text-xs text-slate-500">Scan with any UPI app</p>
        </div>
        <div className="space-y-3">
          <a
            href={link}
            className="bg-brand-gradient inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg text-base font-medium text-primary-foreground transition-transform duration-150 hover:opacity-95 active:scale-[0.97]"
          >
            <Smartphone className="size-5" strokeWidth={1.75} /> Pay {amount} with UPI
          </a>
          <div className="flex items-center gap-2 rounded-lg border p-2 pl-3">
            <span className="min-w-0 flex-1 truncate font-mono text-sm" title={booking.payeeVpa}>
              {booking.payeeVpa}
            </span>
            <Button variant="outline" className="h-11 shrink-0 px-3" onClick={copyVpa}>
              <Copy strokeWidth={1.75} /> Copy UPI ID
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            If your UPI app blocks the link, copy the UPI ID and pay {amount} by hand. Add {booking.reference} as the note if you can.
          </p>
        </div>
      </div>

      <div className="flex gap-3 rounded-lg border border-warning/40 bg-warning/10 p-4 text-sm">
        <ShieldCheck className="mt-0.5 size-5 shrink-0 text-warning" strokeWidth={1.75} />
        <div>
          <p>
            <span className="font-medium">Before you pay, check the name.</span> Your UPI app should show{" "}
            <span className="font-semibold">{booking.payeeName}</span> for {booking.payeeVpa}. If it shows a different name, don&apos;t pay.
          </p>
          <button
            type="button"
            onClick={onPayeeMismatch}
            disabled={busy}
            className="mt-1 inline-flex min-h-11 items-center font-medium underline underline-offset-4 disabled:opacity-60"
          >
            {busy ? "Cancelling…" : "Name doesn't match? Don't pay — report it"}
          </button>
        </div>
      </div>

      <div className="border-t pt-5">
        <UtrForm bookingId={booking.id} onSubmitted={onChange} />
      </div>
        </>
      )}
    </div>
  );
}
