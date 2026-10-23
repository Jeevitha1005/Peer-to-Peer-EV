import { DateTime } from "luxon";

export const IST = "Asia/Kolkata";

export function toIST(iso: string | Date): DateTime {
  const dt = typeof iso === "string" ? DateTime.fromISO(iso) : DateTime.fromJSDate(iso);
  return dt.setZone(IST);
}

/** "Fri 24 Oct, 2:30 PM" */
export function formatDateTime(iso: string | Date): string {
  return toIST(iso).toFormat("ccc d LLL, h:mm a");
}

/** "Fri 24 Oct, 2:30 PM – 4:00 PM" */
export function formatSlotRange(startIso: string | Date, endIso: string | Date): string {
  return `${formatDateTime(startIso)} – ${toIST(endIso).toFormat("h:mm a")}`;
}
