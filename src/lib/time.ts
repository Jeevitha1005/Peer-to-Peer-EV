import { DateTime } from "luxon";

export const IST = "Asia/Kolkata";

export function toIST(iso: string | Date): DateTime {
  const dt = typeof iso === "string" ? DateTime.fromISO(iso) : DateTime.fromJSDate(iso);
  return dt.setZone(IST);
}

/** The one IST date-time format: "Sat, 24 Oct · 2:30 PM". */
export function formatDateTime(iso: string | Date): string {
  return toIST(iso).toFormat("ccc, d LLL · h:mm a");
}

/** "Oct 2026" (IST), e.g. "On Plugo since". */
export function formatMonthYear(iso: string | Date): string {
  return toIST(iso).toFormat("LLL yyyy");
}

/** "24 Oct" (IST), e.g. review dates. */
export function formatShortDate(iso: string | Date): string {
  return toIST(iso).toFormat("d LLL");
}

/** 480 → "8:00 AM", 1440 → "12:00 AM (midnight)" style labels for opening hours. */
export function minuteToLabel(minute: number): string {
  if (minute >= 1440) return "Midnight";
  return DateTime.fromObject({ hour: Math.floor(minute / 60), minute: minute % 60 }).toFormat("h:mm a");
}

/** "1h 30m", "30m", "2h" */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h}h` : "", m ? `${m}m` : ""].filter(Boolean).join(" ") || "0m";
}

/** "Sat, 24 Oct · 2:30 PM – 4:00 PM" */
export function formatSlotRange(startIso: string | Date, endIso: string | Date): string {
  return `${formatDateTime(startIso)} – ${toIST(endIso).toFormat("h:mm a")}`;
}
