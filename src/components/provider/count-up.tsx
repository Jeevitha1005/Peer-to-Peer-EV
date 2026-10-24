"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { formatINR } from "@/lib/money";

/**
 * Counts from 0 to `value` in ~600 ms (shows the value straight away with reduced motion).
 * `money` (paise → ₹) is a flag, not a format function: functions can't cross from server to client components.
 */
export function CountUp({ value, money = false }: { value: number; money?: boolean }) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    let frame = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - start) / 600);
      setShown(Math.round(value * (1 - Math.pow(1 - p, 3))));
      if (p < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  const n = reduceMotion ? value : shown;
  return <>{money ? formatINR(n) : String(n)}</>;
}
