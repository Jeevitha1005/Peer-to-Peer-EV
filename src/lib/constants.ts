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

/** Only allow same-site relative paths as a post-login redirect. */
export function safeNext(next: string | null | undefined): string | null {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return null;
  return next;
}
