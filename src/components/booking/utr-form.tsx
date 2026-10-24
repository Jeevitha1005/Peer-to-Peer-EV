"use client";

import { CircleCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type FormEvent } from "react";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api";
import { UTR_REGEX } from "@/lib/upi";
import { cn } from "@/lib/utils";
import type { BookingViewDto } from "@/server/bookings/service";

type Props = { bookingId: string; onSubmitted: (b: BookingViewDto) => void };

export function UtrForm({ bookingId, onSubmitted }: Props) {
  const [utr, setUtr] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const complete = UTR_REGEX.test(utr);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!complete) {
      setError("That UTR must be exactly 12 digits.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      onSubmitted(await api<BookingViewDto>(`/api/bookings/${bookingId}/utr`, { body: { utr } }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't submit the UTR. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-2" noValidate>
      <div className="flex items-center justify-between">
        <Label htmlFor="utr">12-digit UTR / UPI Ref No.</Label>
        <span className={cn("text-xs tabular-nums", complete ? "font-semibold text-success" : "text-muted-foreground")}>{utr.length}/12</span>
      </div>
      <div className="relative">
        <Input
          id="utr"
          inputMode="numeric"
          autoComplete="off"
          placeholder="e.g. 412345678901"
          value={utr}
          onChange={(e) => setUtr(e.target.value.replace(/\D/g, "").slice(0, 12))}
          aria-invalid={error ? true : undefined}
          className={cn("h-12 pr-11 font-mono text-lg tracking-[0.2em]", complete && "border-success")}
        />
        <AnimatePresence>
          {complete && (
            <motion.span
              initial={{ opacity: 0, scale: 0.6 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              className="absolute top-1/2 right-3 -translate-y-1/2 text-success"
            >
              <CircleCheck className="size-5" strokeWidth={2} aria-label="12 digits entered" />
            </motion.span>
          )}
        </AnimatePresence>
      </div>
      <p className="text-xs text-muted-foreground">
        Find it in your UPI app → transaction details (GPay calls it &ldquo;UPI transaction ID&rdquo;).
      </p>
      <FormError message={error} />
      <Button type="submit" disabled={pending || !complete} className="bg-brand-gradient h-12 w-full text-base transition-transform duration-150 hover:opacity-95 active:scale-[0.97]">
        {pending ? "Submitting…" : "I've paid — submit UTR"}
      </Button>
    </form>
  );
}
