"use client";

import { Star } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { BookingViewDto } from "@/server/bookings/service";

const RATING_LABEL = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];

/** Verified-customer rating: only shown to the driver of a COMPLETED booking, once. */
export function ReviewForm({ bookingId, onDone }: { bookingId: string; onDone: (b: BookingViewDto) => void }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (rating === 0) {
      setError("Pick 1 to 5 stars.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      onDone(await api<BookingViewDto>(`/api/bookings/${bookingId}/review`, { body: { rating, comment } }));
      toast.success("Thanks! Your review helps other drivers.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save your review. Please try again.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={submit} className="rounded-xl border p-5" noValidate>
      <h3 className="font-semibold">How was this charger?</h3>
      <p className="mt-1 text-sm text-muted-foreground">Your rating is shown on the listing as a verified booking.</p>
      <div role="radiogroup" aria-label="Rating" className="mt-3 flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={rating === n}
            aria-label={`${n} star${n === 1 ? "" : "s"}`}
            onClick={() => setRating(n)}
            className="grid size-11 place-items-center rounded-lg transition-transform duration-150 active:scale-[0.97]"
          >
            <Star className={cn("size-7", n <= rating ? "fill-warning text-warning" : "text-subtle")} strokeWidth={1.75} />
          </button>
        ))}
        <span className="ml-2 text-sm text-muted-foreground">{RATING_LABEL[rating]}</span>
      </div>
      <div className="mt-3 space-y-2">
        <Label htmlFor="review-comment">Anything other drivers should know? (optional)</Label>
        <Textarea id="review-comment" rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Easy to find, the socket worked well." />
      </div>
      <div className="mt-3">
        <FormError message={error} />
      </div>
      <Button type="submit" disabled={pending} className="bg-brand-gradient mt-3 h-11 px-5">
        {pending ? "Saving…" : "Submit review"}
      </Button>
    </form>
  );
}
