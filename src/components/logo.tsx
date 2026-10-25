import { PlugZap } from "lucide-react";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2 font-heading text-xl font-semibold", className)}>
      <span className="bg-brand-gradient grid size-8 place-items-center rounded-lg text-primary-foreground shadow-sm">
        <PlugZap className="size-4.5" strokeWidth={2} aria-hidden />
      </span>
      Plugo
    </span>
  );
}
