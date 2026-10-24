// Pure slot math (ARCHITECTURE §7.2): inputs in, outputs out. No DB, no env, no clock — `now` is passed in.
import { DateTime } from "luxon";
import { IST } from "@/lib/time";
import type { ErrorCode } from "@/server/errors";

export type SlotConfig = { stepMin: number; leadMin: number; horizonDays: number; maxDurationMin: number };
export type OpeningHours = { openMinute: number; closeMinute: number; openDays: number[] };
export type BusyRange = { startAt: Date; endAt: Date };
/** One entry per socket of the chosen vehicle type: that socket's active bookings. */
export type SocketBusy = BusyRange[][];
export type Slot = { startAt: string; label: string; maxDurationMinutes: number; freeSockets: number };
export type BookingDay = { date: string; label: string; open: boolean };

const overlaps = (b: BusyRange, start: number, end: number) => b.startAt.getTime() < end && b.endAt.getTime() > start;

/** Longest bookable length from `start`, in steps, stopping at close time, the next booking, or the max. */
export function maxDurationFrom(start: DateTime, close: DateTime, busy: BusyRange[], config: SlotConfig): number {
  let minutes = 0;
  while (minutes + config.stepMin <= config.maxDurationMin) {
    const end = start.plus({ minutes: minutes + config.stepMin });
    if (end > close) break;
    if (busy.some((b) => overlaps(b, start.toMillis(), end.toMillis()))) break;
    minutes += config.stepMin;
  }
  return minutes;
}

/**
 * A start is offered while at least one socket is free at that moment; booked sockets are hidden.
 * maxDurationMinutes is the longest run any single free socket allows.
 */
export function generateSlots(input: { date: string; hours: OpeningHours; sockets: SocketBusy; now: Date; config: SlotConfig }): Slot[] {
  const { hours, sockets, config } = input;
  const day = DateTime.fromISO(input.date, { zone: IST }).startOf("day");
  if (!day.isValid || !hours.openDays.includes(day.weekday) || sockets.length === 0) return [];

  const now = DateTime.fromJSDate(input.now);
  const earliest = now.plus({ minutes: config.leadMin });
  const latest = now.plus({ days: config.horizonDays });
  const close = day.plus({ minutes: hours.closeMinute });

  const slots: Slot[] = [];
  for (let m = hours.openMinute; m + config.stepMin <= hours.closeMinute; m += config.stepMin) {
    const start = day.plus({ minutes: m });
    if (start < earliest || start > latest) continue;
    const t = start.toMillis();
    const free = sockets.filter((busy) => !busy.some((b) => t >= b.startAt.getTime() && t < b.endAt.getTime()));
    const maxDurationMinutes = Math.max(0, ...free.map((busy) => maxDurationFrom(start, close, busy, config)));
    if (maxDurationMinutes === 0) continue;
    slots.push({ startAt: start.toUTC().toISO() ?? "", label: start.toFormat("HH:mm"), maxDurationMinutes, freeSockets: free.length });
  }
  return slots;
}

/** Socket numbers (1-based) with nothing booked in [startAt, endAt). The DB exclusion constraint is still the final guard. */
export function freeSocketNumbers(sockets: SocketBusy, startAt: Date, endAt: Date): number[] {
  const start = startAt.getTime();
  const end = endAt.getTime();
  return sockets.flatMap((busy, i) => (busy.some((b) => overlaps(b, start, end)) ? [] : [i + 1]));
}

/** The date tabs: today (IST) and the following days up to the booking horizon. */
export function bookingDays(now: Date, hours: OpeningHours, horizonDays: number): BookingDay[] {
  const today = DateTime.fromJSDate(now).setZone(IST).startOf("day");
  return Array.from({ length: horizonDays }, (_, i) => {
    const d = today.plus({ days: i });
    return {
      date: d.toISODate() ?? "",
      label: i === 0 ? "Today" : i === 1 ? "Tomorrow" : d.toFormat("ccc d"),
      open: hours.openDays.includes(d.weekday),
    };
  });
}

/** Server-side re-validation of a booking request. Returns the problem, or null if it's fine. */
export function checkBookingRequest(input: {
  startAt: Date;
  durationMinutes: number;
  hours: OpeningHours;
  now: Date;
  config: SlotConfig;
}): { code: ErrorCode; message: string } | null {
  const { durationMinutes: d, hours, config } = input;
  if (d < config.stepMin || d > config.maxDurationMin || d % config.stepMin !== 0) {
    return { code: "VALIDATION_ERROR", message: `Pick a duration between ${config.stepMin} and ${config.maxDurationMin} minutes.` };
  }

  const start = DateTime.fromJSDate(input.startAt).setZone(IST);
  const minuteOfDay = start.hour * 60 + start.minute;
  if (start.second !== 0 || start.millisecond !== 0 || (minuteOfDay - hours.openMinute) % config.stepMin !== 0) {
    return { code: "VALIDATION_ERROR", message: "Pick a start time from the slot list." };
  }
  if (!hours.openDays.includes(start.weekday) || minuteOfDay < hours.openMinute || minuteOfDay + d > hours.closeMinute) {
    return { code: "OUTSIDE_OPEN_HOURS", message: "That time is outside the charger's opening hours." };
  }

  const now = DateTime.fromJSDate(input.now);
  if (start < now.plus({ minutes: config.leadMin })) {
    return { code: "SLOT_UNAVAILABLE", message: `That start time is too soon. Pick a slot at least ${config.leadMin} minutes from now.` };
  }
  if (start > now.plus({ days: config.horizonDays })) {
    return { code: "VALIDATION_ERROR", message: `You can book up to ${config.horizonDays} days ahead.` };
  }
  return null;
}
