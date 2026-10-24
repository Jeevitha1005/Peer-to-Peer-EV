"use client";

import { useEffect, useState } from "react";

type Props = {
  /** Server-time deadline and window start, ISO. */
  endsAt: string;
  startedAt: string;
  /** The server's clock when the booking was fetched, so a wrong phone clock doesn't change the countdown. */
  serverNow: string;
  onExpire?: () => void;
};

const R = 34;
const C = 2 * Math.PI * R;

/** Amber ring that empties as the payment window runs out. */
export function CountdownRing({ endsAt, startedAt, serverNow, onExpire }: Props) {
  const end = new Date(endsAt).getTime();
  const total = Math.max(1, end - new Date(startedAt).getTime());
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const offset = new Date(serverNow).getTime() - Date.now();
    const tick = () => setNow(Date.now() + offset);
    const first = setTimeout(tick, 0);
    const t = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [serverNow]);

  const left = now === null ? end - new Date(serverNow).getTime() : Math.max(0, end - now);
  useEffect(() => {
    if (now !== null && left === 0) onExpire?.();
  }, [now, left, onExpire]);

  const safeLeft = Math.max(0, left);
  const mm = Math.floor(safeLeft / 60_000);
  const ss = Math.floor((safeLeft % 60_000) / 1000);
  const fraction = Math.min(1, safeLeft / total);

  return (
    <div className="relative size-24 shrink-0" role="timer" aria-label={`${mm} minutes ${ss} seconds left to pay`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={R} fill="none" strokeWidth="6" className="stroke-muted" />
        <circle
          cx="40"
          cy="40"
          r={R}
          fill="none"
          strokeWidth="6"
          strokeLinecap="round"
          className="stroke-warning transition-[stroke-dashoffset] duration-1000 ease-linear"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - fraction)}
        />
      </svg>
      <span className="absolute inset-0 grid place-items-center font-heading text-lg font-semibold tabular-nums">
        {mm}:{String(ss).padStart(2, "0")}
      </span>
    </div>
  );
}
