"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { REPORT_REASON_LABEL, type ReportReasonName } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { BookingViewDto } from "@/server/bookings/service";

type Props = {
  bookingId: string;
  reasons: ReportReasonName[];
  initialReason: ReportReasonName | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDone: (b: BookingViewDto) => void;
};

function ReportForm({ bookingId, reasons, initialReason, onDone }: Omit<Props, "open" | "onOpenChange">) {
  const [reason, setReason] = useState<ReportReasonName | null>(initialReason && reasons.includes(initialReason) ? initialReason : null);
  const [details, setDetails] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!reason) {
      setError("Pick what went wrong.");
      return;
    }
    if (details.trim().length < 10) {
      setError("Tell us a little more (at least 10 characters).");
      return;
    }
    setPending(true);
    setError(null);
    try {
      onDone(await api<BookingViewDto>(`/api/bookings/${bookingId}/report`, { body: { reason, details } }));
      toast.success("Thanks. We've received your report.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send your report. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-1 flex-col gap-5 overflow-y-auto px-6 pb-6" noValidate>
      <fieldset>
        <legend className="text-sm font-medium">What went wrong?</legend>
        <div role="radiogroup" className="mt-2 space-y-1.5">
          {reasons.map((r) => (
            <label
              key={r}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2 text-sm transition-colors",
                reason === r ? "border-primary bg-accent text-accent-foreground" : "hover:bg-muted/60",
              )}
            >
              <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} className="size-4 accent-[var(--primary)]" />
              {REPORT_REASON_LABEL[r]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="space-y-2">
        <Label htmlFor="report-details">What happened?</Label>
        <Textarea
          id="report-details"
          rows={4}
          maxLength={500}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="For example: my UPI app showed a different name, so I didn't pay."
        />
        <p className="text-right text-xs text-subtle">{details.trim().length}/500</p>
      </div>
      <p className="rounded-lg bg-muted p-3 text-sm text-muted-foreground">For refunds, contact the provider directly by email; Plugo doesn&apos;t hold money.</p>
      <FormError message={error} />
      <Button type="submit" disabled={pending} className="h-11">
        {pending ? "Sending…" : "Send report"}
      </Button>
    </form>
  );
}

/** "Report a problem": reason + details. Only the Plugo team sees the details; the provider gets the reason only. */
export function ReportSheet({ open, onOpenChange, ...form }: Props) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
        <SheetHeader className="p-6 pr-14">
          <SheetTitle>Report a problem</SheetTitle>
          <SheetDescription>The Plugo team reviews every report. The provider is told the reason, not your message.</SheetDescription>
        </SheetHeader>
        {/* Remount on open so a fresh sheet starts from the preselected reason. */}
        {open && <ReportForm key={form.initialReason ?? "none"} {...form} />}
      </SheetContent>
    </Sheet>
  );
}
