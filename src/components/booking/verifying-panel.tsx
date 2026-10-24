"use client";

import { ShieldCheck } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";

const HINTS = ["Checking bank email…", "Waiting for the provider…", "This usually takes a minute or two…"];

export function VerifyingPanel({ utr }: { utr: string | null }) {
  const reduceMotion = useReducedMotion();
  const [hint, setHint] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setHint((h) => (h + 1) % HINTS.length), 2500);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="flex flex-col items-center py-6 text-center" aria-live="polite">
      <motion.div
        className="grid size-20 place-items-center rounded-full bg-warning/15 text-warning"
        animate={reduceMotion ? { opacity: [0.7, 1, 0.7] } : { scale: [1, 1.08, 1], opacity: [0.85, 1, 0.85] }}
        transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
      >
        <ShieldCheck className="size-9" strokeWidth={1.75} />
      </motion.div>
      <h2 className="mt-5 text-xl font-semibold">Verifying payment…</h2>
      <div className="mt-1 h-6">
        <AnimatePresence mode="wait">
          <motion.p
            key={hint}
            initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduceMotion ? 0 : -6 }}
            transition={{ duration: 0.25 }}
            className="text-sm text-muted-foreground"
          >
            {HINTS[hint]}
          </motion.p>
        </AnimatePresence>
      </div>
      {utr && (
        <p className="mt-4 text-xs text-muted-foreground">
          UTR <span className="font-mono">{utr}</span> · this page updates by itself
        </p>
      )}
    </div>
  );
}
