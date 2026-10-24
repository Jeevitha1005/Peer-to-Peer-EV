"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { formatINRShort } from "@/lib/money";
import { formatDuration } from "@/lib/time";
import { cn } from "@/lib/utils";
import { computeAmountPaise } from "@/server/bookings/pricing";
import type { BookingDay, Slot } from "@/server/bookings/slots";

type SlotsResponse = { date: string; days: BookingDay[]; slots: Slot[]; pricePerHourPaise: number };
type Props = { listingId: string; pricePerHourPaise: number };

export function BookingPanel({ listingId, pricePerHourPaise }: Props) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [days, setDays] = useState<BookingDay[]>([]);
  const [date, setDate] = useState<string | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [start, setStart] = useState<Slot | null>(null);
  const [duration, setDuration] = useState(60);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState(false);

  // `n` forces a refetch of the same date (retry, or after "slot just taken").
  const [request, setRequest] = useState<{ date: string | null; n: number }>({ date: null, n: 0 });
  const seq = useRef(0);

  // Only the newest request may update the grid (fast date taps can resolve out of order).
  useEffect(() => {
    const id = ++seq.current;
    const q = request.date ? `?${new URLSearchParams({ date: request.date })}` : "";
    api<SlotsResponse>(`/api/listings/${listingId}/slots${q}`).then(
      (res) => {
        if (id !== seq.current) return;
        setDays(res.days);
        setDate(res.date);
        setSlots(res.slots);
      },
      () => id === seq.current && setLoadError(true),
    );
  }, [listingId, request]);

  function load(forDate: string | null) {
    setSlots(null);
    setLoadError(false);
    setStart(null);
    if (forDate) setDate(forDate);
    setRequest((r) => ({ date: forDate, n: r.n + 1 }));
  }

  function pickStart(slot: Slot) {
    setError(null);
    setStart(slot);
    setDuration((d) => Math.min(Math.max(d, 30), slot.maxDurationMinutes));
  }

  async function book() {
    if (!start) return;
    setBooking(true);
    setError(null);
    try {
      const res = await api<{ id: string }>("/api/bookings", { body: { listingId, startAt: start.startAt, durationMinutes: duration } });
      router.push(`/bookings/${res.id}`);
    } catch (err) {
      setBooking(false);
      if (err instanceof ApiError && err.status === 401) {
        toast("Log in as a User to book this charger.");
        router.push(`/login?${new URLSearchParams({ next: `/listings/${listingId}` })}`);
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        setError("You're logged in as a Charging Provider or Developer. Log in with a User account to book.");
        return;
      }
      if (err instanceof ApiError && err.code === "SLOT_UNAVAILABLE") {
        toast.error(err.message);
        load(date);
        return;
      }
      setError(err instanceof ApiError ? err.message : "Couldn't book. Please try again.");
    }
  }

  const amount = computeAmountPaise(pricePerHourPaise, duration);
  const startMs = start ? new Date(start.startAt).getTime() : 0;
  const inRange = (s: Slot) => start !== null && new Date(s.startAt).getTime() >= startMs && new Date(s.startAt).getTime() < startMs + duration * 60_000;
  const durations = start ? Array.from({ length: start.maxDurationMinutes / 30 }, (_, i) => (i + 1) * 30) : [];
  const currentDay = days.find((d) => d.date === date);

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">Book a slot</h2>
        <span className="text-sm text-muted-foreground">{formatINRShort(pricePerHourPaise)} per hour</span>
      </div>

      <div className="no-scrollbar -mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Date">
        {days.length === 0 && !loadError
          ? Array.from({ length: 4 }, (_, i) => <div key={i} className="h-11 w-20 shrink-0 animate-shimmer rounded-lg bg-muted" />)
          : days.map((d) => (
              <button
                key={d.date}
                type="button"
                role="tab"
                aria-selected={d.date === date}
                disabled={!d.open}
                onClick={() => d.date !== date && load(d.date)}
                className={cn(
                  "flex h-11 shrink-0 flex-col items-center justify-center rounded-lg border px-3 text-sm leading-tight transition-colors",
                  d.date === date ? "border-primary bg-accent font-semibold text-accent-foreground" : "text-muted-foreground hover:text-foreground",
                  !d.open && "opacity-50",
                )}
              >
                {d.label}
                {!d.open && <span className="text-[10px]">Closed</span>}
              </button>
            ))}
      </div>

      <div className="mt-4">
        {loadError ? (
          <div className="rounded-lg border border-dashed p-6 text-center text-sm">
            <p>Couldn&apos;t load the slots.</p>
            <Button variant="outline" className="mt-3 h-11 px-4" onClick={() => load(date)}>
              Try again
            </Button>
          </div>
        ) : slots === null ? (
          <div className="grid grid-cols-4 gap-2" aria-busy="true" aria-label="Loading slots">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="h-11 animate-shimmer rounded-lg bg-muted" />
            ))}
          </div>
        ) : slots.length === 0 ? (
          <p className="rounded-lg border border-dashed p-6 text-center text-sm text-muted-foreground">
            {currentDay && !currentDay.open ? "Closed on this day. Pick another date." : "No free slots left on this day. Try another date."}
          </p>
        ) : (
          <div className="grid grid-cols-4 gap-2">
            {slots.map((s) => {
              const selected = inRange(s);
              return (
                <button
                  key={s.startAt}
                  type="button"
                  onClick={() => pickStart(s)}
                  aria-pressed={start?.startAt === s.startAt}
                  className={cn(
                    "relative h-11 rounded-lg border text-sm tabular-nums transition-colors duration-150 active:scale-[0.97]",
                    selected ? "border-primary text-primary-foreground" : "hover:border-primary hover:text-primary",
                  )}
                >
                  {/* The selected range grows/shrinks slot by slot as the start or duration changes. */}
                  <AnimatePresence initial={false}>
                    {selected && (
                      <motion.span
                        key="selected"
                        aria-hidden
                        className="absolute inset-0 rounded-[inherit] bg-primary"
                        initial={{ opacity: 0, scale: 0.85 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.85 }}
                        transition={{ duration: 0.18, ease: "easeOut" }}
                      />
                    )}
                  </AnimatePresence>
                  <span className="relative">{s.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {start && (
        <div className="mt-5">
          <p className="text-sm font-medium">How long?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {durations.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={duration === d}
                onClick={() => setDuration(d)}
                className={cn(
                  "h-11 rounded-full border px-3.5 text-sm font-medium transition-colors duration-150",
                  duration === d ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {formatDuration(d)}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-5">
        <FormError message={error} />
      </div>

      <Button
        onClick={book}
        disabled={!start || booking}
        className="bg-brand-gradient mt-3 h-12 w-full text-base transition-transform duration-150 hover:opacity-95 active:scale-[0.97]"
      >
        {booking ? (
          "Booking…"
        ) : start ? (
          <>
            Book for{" "}
            <motion.span key={amount} initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
              {formatINRShort(amount)}
            </motion.span>
          </>
        ) : (
          "Pick a start time"
        )}
      </Button>
      <p className="mt-3 text-center text-xs text-muted-foreground">You&apos;ll pay the owner directly by UPI. The exact address is shared once payment is verified.</p>
    </div>
  );
}
