"use client";

import { Check } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";

type Props = { steps: readonly string[]; current: number; onStepClick: (index: number) => void };

/** Completed steps are clickable so the provider can go back and edit. */
export function StepIndicator({ steps, current, onStepClick }: Props) {
  const reduceMotion = useReducedMotion();
  return (
    <ol className="flex items-center gap-1 sm:gap-2" aria-label="Listing steps">
      {steps.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} className="flex min-w-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => done && onStepClick(i)}
              disabled={!done}
              aria-current={active ? "step" : undefined}
              className={cn(
                "relative flex h-11 items-center gap-2 rounded-full px-2 text-sm font-medium transition-colors sm:px-3",
                active ? "text-accent-foreground" : done ? "text-foreground hover:text-primary" : "text-subtle",
              )}
            >
              {active && (
                <motion.span
                  layoutId="wizard-step"
                  className="absolute inset-0 rounded-full bg-accent"
                  transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 400, damping: 35 }}
                />
              )}
              <span
                className={cn(
                  "relative grid size-6 shrink-0 place-items-center rounded-full text-xs",
                  done ? "bg-primary text-primary-foreground" : active ? "bg-primary text-primary-foreground" : "border border-border",
                )}
              >
                {done ? <Check className="size-3.5" strokeWidth={2.5} /> : i + 1}
              </span>
              <span className={cn("relative truncate", active ? "inline" : "hidden md:inline")}>{label}</span>
            </button>
            {i < steps.length - 1 && <span aria-hidden className="h-px w-3 shrink-0 bg-border sm:w-6" />}
          </li>
        );
      })}
    </ol>
  );
}
