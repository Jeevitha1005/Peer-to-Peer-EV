// Safe for the browser: no secrets here.

export const SESSION_COOKIE = "jeev_session";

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

export const MAX_LISTING_PHOTOS = 3;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;
export const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

export const SEARCH_RADII_KM = [1, 2, 5, 10, 25] as const;

/** Only allow same-site relative paths as a post-login redirect. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
