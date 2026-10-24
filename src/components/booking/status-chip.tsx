import { BOOKING_STATUS, type BookingStatusName } from "@/lib/constants";
import { cn } from "@/lib/utils";

const TONE = {
  warning: "bg-warning/15 text-warning",
  success: "bg-success/15 text-success",
  muted: "bg-muted text-muted-foreground",
  error: "bg-error/15 text-error",
} as const;

export function StatusChip({ status, className }: { status: BookingStatusName; className?: string }) {
  const s = BOOKING_STATUS[status];
  return <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-semibold whitespace-nowrap", TONE[s.tone], className)}>{s.label}</span>;
}
