"use client";

import { useCallback, useRef } from "react";

/** Calls onUnlock after `taps` clicks within `windowMs` (the hidden Developer trigger: 5 taps in 3 s). */
export function useTapUnlock(onUnlock: () => void, taps = 5, windowMs = 3000) {
  const times = useRef<number[]>([]);
  return useCallback(() => {
    const now = Date.now();
    times.current = [...times.current.filter((t) => now - t < windowMs), now];
    if (times.current.length >= taps) {
      times.current = [];
      onUnlock();
    }
  }, [onUnlock, taps, windowMs]);
}
