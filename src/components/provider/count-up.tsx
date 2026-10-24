"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

/** Counts from 0 to `value` in ~600 ms (shows the value straight away with reduced motion). */
export function CountUp({ value, format = (n) => String(n) }: { value: number; format?: (n: number) => string }) {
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

  return <>{format(reduceMotion ? value : shown)}</>;
}
