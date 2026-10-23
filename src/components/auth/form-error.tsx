"use client";

import { AnimatePresence, motion } from "motion/react";

export function FormError({ id, message }: { id?: string; message: string | null }) {
  return (
    <AnimatePresence initial={false}>
      {message && (
        <motion.p
          id={id}
          role="alert"
          initial={{ opacity: 0, y: -4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: "easeOut" }}
          className="text-sm text-error"
        >
          {message}
        </motion.p>
      )}
    </AnimatePresence>
  );
}
