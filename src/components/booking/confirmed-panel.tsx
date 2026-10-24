"use client";

import { Mail, MapPin, Navigation } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect } from "react";
import type { BookingViewDto } from "@/server/bookings/service";

type Props = { booking: BookingViewDto; celebrate: boolean };

/** Checkmark draw-in, a confetti burst (only when it just turned CONFIRMED), and the address card sliding up. */
export function ConfirmedPanel({ booking, celebrate }: Props) {
  const reduceMotion = useReducedMotion();
  const loc = booking.location;

  useEffect(() => {
    if (!celebrate || reduceMotion) return;
    void import("canvas-confetti").then(({ default: confetti }) => {
      const colors = ["--primary", "--primary-dark", "--warning"].map((v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim());
      confetti({ particleCount: 120, spread: 75, origin: { y: 0.35 }, colors, disableForReducedMotion: true });
    });
  }, [celebrate, reduceMotion]);

  return (
    <div>
      <div className="flex flex-col items-center py-4 text-center">
        <svg viewBox="0 0 52 52" className="size-20" aria-hidden>
          <motion.circle
            cx="26"
            cy="26"
            r="24"
            fill="none"
            strokeWidth="3"
            className="stroke-success"
            initial={{ pathLength: reduceMotion ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.45, ease: "easeOut" }}
          />
          <motion.path
            d="M15 27 l7 7 l15 -15"
            fill="none"
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="stroke-success"
            initial={{ pathLength: reduceMotion ? 1 : 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.35, delay: reduceMotion ? 0 : 0.35, ease: "easeOut" }}
          />
        </svg>
        <h2 className="mt-4 text-2xl font-semibold">{booking.status === "COMPLETED" ? "Booking completed" : "You're booked!"}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {booking.confirmedVia === "AUTO_BANK_EMAIL" ? "Payment matched with the bank's credit alert." : "The provider confirmed your payment."}
        </p>
      </div>

      {loc && (
        <motion.section
          initial={{ opacity: 0, y: reduceMotion ? 0 : 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, delay: reduceMotion ? 0 : 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="mt-4 rounded-xl border bg-accent/40 p-5"
        >
          <h3 className="flex items-center gap-2 font-semibold">
            <MapPin className="size-4 text-primary" strokeWidth={1.75} /> Where to go
          </h3>
          <p className="mt-2 text-sm">{[loc.addressLine, loc.landmark, `${loc.city} ${loc.pincode}`].filter(Boolean).join(", ")}</p>
          {loc.accessInstructions && <p className="mt-3 text-sm whitespace-pre-line text-muted-foreground">{loc.accessInstructions}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href={`https://www.openstreetmap.org/?mlat=${loc.lat}&mlon=${loc.lng}#map=17/${loc.lat}/${loc.lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"
            >
              <Navigation className="size-4" strokeWidth={1.75} /> Open in map
            </a>
            <a href={`mailto:${loc.providerEmail}?subject=${encodeURIComponent(`Jeev booking ${booking.reference}`)}`} className="inline-flex h-11 items-center gap-2 rounded-lg border bg-card px-4 text-sm font-medium">
              <Mail className="size-4" strokeWidth={1.75} /> Email the provider
            </a>
          </div>
        </motion.section>
      )}
    </div>
  );
}
