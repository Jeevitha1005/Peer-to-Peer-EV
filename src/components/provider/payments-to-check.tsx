"use client";

import { BadgeCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { PaymentActions } from "@/components/provider/payment-actions";
import { formatINR } from "@/lib/money";
import { formatDateTime, formatSlotRange } from "@/lib/time";
import type { ProviderBookingDto } from "@/server/bookings/provider";

export function PaymentsToCheck({ items }: { items: ProviderBookingDto[] }) {
  const router = useRouter();
  const [done, setDone] = useState<Set<string>>(new Set());
  const visible = items.filter((b) => !done.has(b.id));

  if (visible.length === 0) {
    return (
      <EmptyState
        icon={BadgeCheck}
        title="No payments waiting"
        body="When a driver enters a UTR, it shows up here and in your email so you can confirm it."
        action={{ href: "/provider/bookings", label: "View all bookings" }}
      />
    );
  }

  return (
    <ul className="space-y-3">
      <AnimatePresence initial={false}>
        {visible.map((b) => (
          <motion.li key={b.id} layout exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.25 }} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold">
                  {b.userName} · {formatINR(b.amountPaise)}
                </p>
                <p className="text-sm text-muted-foreground">
                  <Link href={`/bookings/${b.id}`} className="hover:text-foreground">
                    {b.reference}
                  </Link>{" "}
                  · {b.listingTitle} · {b.spot} · {formatSlotRange(b.startAt, b.endAt)}
                </p>
              </div>
              {b.utrSubmittedAt && <p className="text-xs text-muted-foreground">UTR sent {formatDateTime(b.utrSubmittedAt)}</p>}
            </div>
            <p className="mt-3 rounded-lg bg-warning/10 p-3 text-sm">
              Check your bank SMS or app for UTR <span className="font-mono font-semibold">{b.utr}</span>.
            </p>
            <div className="mt-3">
              <PaymentActions
                bookingId={b.id}
                amountPaise={b.amountPaise}
                onDone={() => {
                  setDone((s) => new Set(s).add(b.id));
                  router.refresh();
                }}
              />
            </div>
          </motion.li>
        ))}
      </AnimatePresence>
    </ul>
  );
}
