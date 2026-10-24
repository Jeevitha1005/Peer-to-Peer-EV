// Safe for the browser: no secrets here.

export const SESSION_COOKIE = "plugo_session";

export const OTP_LENGTH = 6;
export const OTP_RESEND_SEC = 60;

export type RoleName = "USER" | "PROVIDER" | "DEVELOPER";

export const ROLE_LABEL: Record<RoleName, string> = {
  USER: "User",
  PROVIDER: "Charging Provider",
  DEVELOPER: "Developer",
};

/** Where each role lands after login once the profile is complete. */
export const ROLE_HOME: Record<RoleName, string> = {
  USER: "/search",
  PROVIDER: "/provider",
  DEVELOPER: "/dev",
};

export function needsOnboarding(user: { role: RoleName; fullName: string | null; upiVpa: string | null }): boolean {
  if (!user.fullName) return true;
  return user.role === "PROVIDER" && !user.upiVpa;
}

export const CONNECTOR_TYPES = ["SOCKET_15A", "TYPE2", "CCS2", "BHARAT_AC001", "CHADEMO"] as const;
export type ConnectorName = (typeof CONNECTOR_TYPES)[number];

export const CONNECTOR_LABEL: Record<ConnectorName, string> = {
  SOCKET_15A: "15A socket",
  TYPE2: "Type 2",
  CCS2: "CCS2",
  BHARAT_AC001: "Bharat AC-001",
  CHADEMO: "CHAdeMO",
};

/** ISO weekdays, 1 = Monday … 7 = Sunday. */
export const WEEKDAYS = [
  { day: 1, short: "Mon" },
  { day: 2, short: "Tue" },
  { day: 3, short: "Wed" },
  { day: 4, short: "Thu" },
  { day: 5, short: "Fri" },
  { day: 6, short: "Sat" },
  { day: 7, short: "Sun" },
] as const;

export const VEHICLE_TYPES = ["SCOOTER", "CAR"] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const VEHICLE_LABEL: Record<VehicleType, string> = { SCOOTER: "Scooter", CAR: "Car" };

export const isVehicleType = (v: unknown): v is VehicleType => v === "SCOOTER" || v === "CAR";

/** How many bookable sockets a listing has for this vehicle type. */
export function socketCount(l: { carSockets: number; scooterPoints: number }, v: VehicleType): number {
  return v === "CAR" ? l.carSockets : l.scooterPoints;
}

export function socketLabel(v: VehicleType, socketNo: number): string {
  return v === "CAR" ? `Car socket ${socketNo}` : `Scooter point ${socketNo}`;
}

export function socketSummary(l: { carSockets: number; scooterPoints: number }): string {
  const parts: string[] = [];
  if (l.carSockets > 0) parts.push(`${l.carSockets} car ${l.carSockets === 1 ? "socket" : "sockets"}`);
  if (l.scooterPoints > 0) parts.push(`${l.scooterPoints} scooter ${l.scooterPoints === 1 ? "point" : "points"}`);
  return parts.join(" · ");
}

export const MAX_SOCKETS = 20;

/** Total electricity capacity, entered and shown in watts. */
export function formatWatts(watts: number): string {
  return `${new Intl.NumberFormat("en-IN").format(watts)} W`;
}

export const PHOTO_KINDS = ["BUILDING", "CHARGER"] as const;
export type PhotoKindName = (typeof PHOTO_KINDS)[number];

export const PHOTO_KIND_LABEL: Record<PhotoKindName, string> = { BUILDING: "Building & entrance", CHARGER: "Charging station" };

export const MAX_PHOTOS_PER_KIND = 3;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** "High-quality": the short side must be at least this many pixels. Larger photos are scaled down to MAX_PHOTO_EDGE_PX. */
export const MIN_PHOTO_SHORT_EDGE_PX = 720;
export const MAX_PHOTO_EDGE_PX = 1920;

export const REPORT_REASONS = [
  "PAYEE_NAME_MISMATCH",
  "CHARGER_NOT_WORKING",
  "NOT_AVAILABLE_AT_SLOT",
  "PAYMENT_NOT_ACKNOWLEDGED",
  "UNSAFE_SETUP",
  "OTHER",
] as const;
export type ReportReasonName = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABEL: Record<ReportReasonName, string> = {
  PAYEE_NAME_MISMATCH: "The UPI name didn't match the provider",
  CHARGER_NOT_WORKING: "The charger didn't work",
  NOT_AVAILABLE_AT_SLOT: "The charger wasn't available at my slot",
  PAYMENT_NOT_ACKNOWLEDGED: "I paid but the provider didn't acknowledge it",
  UNSAFE_SETUP: "The setup looked unsafe",
  OTHER: "Something else",
};

export const REPORT_STATUSES = ["OPEN", "REVIEWED", "DISMISSED", "ACTION_TAKEN"] as const;
export type ReportStatusName = (typeof REPORT_STATUSES)[number];

/** What the driver sees about their own report (never anything about other reports). */
export const REPORT_STATUS_LABEL: Record<ReportStatusName, string> = {
  OPEN: "We're looking into it",
  REVIEWED: "Reviewed",
  DISMISSED: "Closed",
  ACTION_TAKEN: "Action taken",
};

/** Reports are accepted up to this many days after the booking's end time. */
export const REPORT_WINDOW_DAYS = 7;

/** cancelReason stored when the driver cancels from "Name doesn't match? Don't pay — report it". */
export const PAYEE_MISMATCH_CANCEL_REASON = "Payee name didn't match the provider";

/** Price per hour in paise (₹3 to ₹10). */
export const MIN_PRICE_PAISE = 300;
export const MAX_PRICE_PAISE = 1000;

export const SEARCH_RADII_KM = [1, 2, 5, 10, 25, 50] as const;

export type BookingStatusName =
  | "PENDING_PAYMENT"
  | "PENDING_VERIFICATION"
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED"
  | "PAYMENT_REJECTED";

/** tone: amber while waiting on someone, emerald when good, muted when over. */
export const BOOKING_STATUS: Record<BookingStatusName, { label: string; tone: "warning" | "success" | "muted" | "error" }> = {
  PENDING_PAYMENT: { label: "Waiting for payment", tone: "warning" },
  PENDING_VERIFICATION: { label: "Verifying payment", tone: "warning" },
  CONFIRMED: { label: "Confirmed", tone: "success" },
  COMPLETED: { label: "Completed", tone: "muted" },
  CANCELLED: { label: "Cancelled", tone: "muted" },
  EXPIRED: { label: "Expired", tone: "muted" },
  PAYMENT_REJECTED: { label: "Payment not received", tone: "error" },
};

/** Only allow same-site relative paths as a post-login redirect. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
