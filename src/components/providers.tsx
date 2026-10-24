"use client";

import { MotionConfig } from "motion/react";
import { ThemeProvider } from "next-themes";

/**
 * Light by default with an intentional dark theme (PLAYBOOK §7.1).
 * reducedMotion="user": with prefers-reduced-motion, Motion drops movement and keeps opacity fades (§7.3).
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem={false} disableTransitionOnChange>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </ThemeProvider>
  );
}
