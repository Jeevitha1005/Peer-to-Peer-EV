import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { computeAmountPaise } from "@/server/bookings/pricing";
import { checkBookingRequest, freeSocketNumbers, generateSlots, type BusyRange, type OpeningHours, type SlotConfig } from "@/server/bookings/slots";

// Checkpoint test #1 (PLAYBOOK §2.1): pure pricing + slot functions only.

const config: SlotConfig = { stepMin: 30, leadMin: 10, horizonDays: 7, maxDurationMin: 240 };
const everyDay: OpeningHours = { openMinute: 7 * 60, closeMinute: 22 * 60, openDays: [1, 2, 3, 4, 5, 6, 7] };
const ist = (iso: string) => DateTime.fromISO(iso, { zone: "Asia/Kolkata" }).toJSDate();

// 2026-10-26 is a Monday; 2026-10-31 is a Saturday.
const MONDAY = "2026-10-26";
const dayBefore = ist("2026-10-25T08:00");
const busy14to15: BusyRange[] = [{ startAt: ist(`${MONDAY}T14:00`), endAt: ist(`${MONDAY}T15:00`) }];

describe("pricing", () => {
  it("₹8/h for 90 minutes is ₹12 (1200 paise); ₹3/h for 30 minutes is ₹1.50; ₹8/h for 45 minutes is ₹6", () => {
    expect(computeAmountPaise(800, 90)).toBe(1200);
    expect(computeAmountPaise(300, 30)).toBe(150);
    expect(computeAmountPaise(800, 45)).toBe(600);
  });

  it("rounds half a paisa up", () => {
    expect(computeAmountPaise(1001, 30)).toBe(501); // 500.5 → 501
    expect(computeAmountPaise(999, 30)).toBe(500); // 499.5 → 500
    expect(computeAmountPaise(1000, 30)).toBe(500); // exact stays exact
  });
});

describe("slots", () => {
  it("returns no slots on a closed day", () => {
    const weekdaysOnly = { ...everyDay, openDays: [1, 2, 3, 4, 5] };
    expect(generateSlots({ date: "2026-10-31", hours: weekdaysOnly, sockets: [[]], now: dayBefore, config })).toEqual([]);
  });

  it("drops starts inside the 10-minute lead time", () => {
    const slots = generateSlots({ date: MONDAY, hours: everyDay, sockets: [[]], now: ist(`${MONDAY}T10:05`), config });
    expect(slots[0]?.label).toBe("10:30");
  });

  it("hides a start only when every socket is booked, and picks a free socket", () => {
    const labels = generateSlots({ date: MONDAY, hours: everyDay, sockets: [busy14to15], now: dayBefore, config }).map((s) => s.label);
    expect(labels).not.toContain("14:00");
    expect(labels).not.toContain("14:30");
    expect(labels).toContain("13:30");
    expect(labels).toContain("15:00");

    const twoSockets = generateSlots({ date: MONDAY, hours: everyDay, sockets: [busy14to15, []], now: dayBefore, config });
    expect(twoSockets.find((s) => s.label === "14:00")?.freeSockets).toBe(1);
    expect(freeSocketNumbers([busy14to15, []], ist(`${MONDAY}T14:30`), ist(`${MONDAY}T15:30`))).toEqual([2]);
    expect(freeSocketNumbers([busy14to15, busy14to15], ist(`${MONDAY}T14:30`), ist(`${MONDAY}T15:30`))).toEqual([]);
  });

  it("caps maxDuration at the next booking", () => {
    const slots = generateSlots({ date: MONDAY, hours: everyDay, sockets: [busy14to15], now: dayBefore, config });
    const max = (label: string) => slots.find((s) => s.label === label)?.maxDurationMinutes;
    expect(max("13:00")).toBe(60);
    expect(max("13:30")).toBe(30);
  });

  it("caps maxDuration at closing time and at 240 minutes", () => {
    const slots = generateSlots({ date: MONDAY, hours: everyDay, sockets: [[]], now: dayBefore, config });
    const max = (label: string) => slots.find((s) => s.label === label)?.maxDurationMinutes;
    expect(max("07:00")).toBe(240);
    expect(max("21:00")).toBe(60);
    expect(max("21:30")).toBe(30);
    expect(slots.at(-1)?.label).toBe("21:30");
  });

  it("server re-validation rejects an off-grid start and accepts a valid one", () => {
    const base = { durationMinutes: 60, hours: everyDay, now: dayBefore, config };
    expect(checkBookingRequest({ ...base, startAt: ist(`${MONDAY}T10:15`) })?.code).toBe("VALIDATION_ERROR");
    expect(checkBookingRequest({ ...base, startAt: ist(`${MONDAY}T21:30`) })?.code).toBe("OUTSIDE_OPEN_HOURS");
    expect(checkBookingRequest({ ...base, startAt: ist(`${MONDAY}T10:30`) })).toBeNull();
  });
});
