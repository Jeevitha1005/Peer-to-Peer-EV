"use client";

import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Reloads the current page (a fresh server render), for error and not-found screens. */
export function RetryButton({ className }: { className?: string }) {
  return (
    <Button onClick={() => window.location.reload()} className={cn("bg-brand-gradient", className)}>
      <RotateCw strokeWidth={1.75} /> Try again
    </Button>
  );
}
