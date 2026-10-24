// Pure: who may report a provider, and for which reasons. No DB, no clock (`now` is passed in).
import { PAYEE_MISMATCH_CANCEL_REASON, REPORT_REASONS, REPORT_WINDOW_DAYS, type ReportReasonName } from "@/lib/constants";

type BookingFacts = {
  status: string;
  endAt: Date;
  hasPayment: boolean;
  cancelledBy: string | null;
  cancelReason: string | null;
};

const AFTER_PAYMENT = new Set(["CONFIRMED", "COMPLETED", "PAYMENT_REJECTED", "EXPIRED"]);

/**
 * The reasons the booking's own driver may report, or [] if none:
 * - after a UTR was submitted: CONFIRMED, COMPLETED, PAYMENT_REJECTED or EXPIRED → any reason;
 * - cancelled by the driver from "Name doesn't match? Don't pay — report it" → PAYEE_NAME_MISMATCH only;
 * - always within REPORT_WINDOW_DAYS of the booking's end.
 */
export function reportableReasons(b: BookingFacts, now: Date): ReportReasonName[] {
  if (now.getTime() > b.endAt.getTime() + REPORT_WINDOW_DAYS * 24 * 60 * 60_000) return [];
  if (AFTER_PAYMENT.has(b.status) && b.hasPayment) return [...REPORT_REASONS];
  if (b.status === "CANCELLED" && b.cancelledBy === "USER" && b.cancelReason === PAYEE_MISMATCH_CANCEL_REASON) return ["PAYEE_NAME_MISMATCH"];
  return [];
}
