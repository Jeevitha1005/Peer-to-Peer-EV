import "server-only";
import { randomInt } from "node:crypto";
import { DateTime } from "luxon";
import type { Booking, BookingStatus, User } from "@/generated/prisma/client";
import { needsOnboarding } from "@/lib/constants";
import { idSchema } from "@/lib/schemas";
import { IST } from "@/lib/time";
import { computeAmountPaise } from "@/server/bookings/pricing";
import { bookingDays, checkBookingRequest, generateSlots, type BookingDay, type Slot, type SlotConfig } from "@/server/bookings/slots";
import { db } from "@/server/db";
import { enqueueEmail } from "@/server/email/outbox";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

/** Statuses that hold a slot. Must match the exclusion constraint's WHERE clause. */
export const ACTIVE_BOOKING_STATUSES: BookingStatus[] = ["PENDING_PAYMENT", "PENDING_VERIFICATION", "CONFIRMED"];

export function slotConfig(): SlotConfig {
  return {
    stepMin: env.SLOT_STEP_MIN,
    leadMin: env.BOOKING_LEAD_MIN,
    horizonDays: env.BOOKING_HORIZON_DAYS,
    maxDurationMin: env.MAX_DURATION_MIN,
  };
}

const notFound = () => new AppError("NOT_FOUND", "We couldn't find that charger.");

export async function getListingSlots(
  listingId: string,
  date: string | undefined,
): Promise<{ date: string; days: BookingDay[]; slots: Slot[]; pricePerHourPaise: number }> {
  if (!idSchema.safeParse(listingId).success) throw notFound();
  const listing = await db.listing.findFirst({
    where: { id: listingId, isActive: true },
    select: { openMinute: true, closeMinute: true, openDays: true, pricePerHourPaise: true },
  });
  if (!listing) throw notFound();

  const now = new Date();
  const day = date ? DateTime.fromISO(date, { zone: IST }) : DateTime.fromJSDate(now).setZone(IST);
  if (!day.isValid) throw new AppError("VALIDATION_ERROR", "Use a date like 2026-10-24.");
  const dayStart = day.startOf("day");

  const busy = await db.booking.findMany({
    where: {
      listingId,
      status: { in: ACTIVE_BOOKING_STATUSES },
      startAt: { lt: dayStart.plus({ days: 1 }).toJSDate() },
      endAt: { gt: dayStart.toJSDate() },
    },
    select: { startAt: true, endAt: true },
  });

  const isoDate = dayStart.toISODate() ?? "";
  return {
    date: isoDate,
    days: bookingDays(now, listing, env.BOOKING_HORIZON_DAYS),
    slots: generateSlots({ date: isoDate, hours: listing, busy, now, config: slotConfig() }),
    pricePerHourPaise: listing.pricePerHourPaise,
  };
}

const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newReference(): string {
  let ref = "JEV-";
  for (let i = 0; i < 6; i++) ref += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return ref;
}

/** Prisma wraps driver errors differently across versions; search the whole chain for the Postgres signal. */
function errorText(err: unknown, depth = 0): string {
  if (!err || typeof err !== "object" || depth > 3) return String(err ?? "");
  const o = err as { message?: unknown; code?: unknown; meta?: unknown; cause?: unknown };
  let meta = "";
  try {
    meta = o.meta ? JSON.stringify(o.meta) : "";
  } catch {
    meta = "";
  }
  return [o.message, o.code, meta, errorText(o.cause, depth + 1)].filter(Boolean).join(" | ");
}
const isOverlapError = (err: unknown) => /23P01|no_overlapping_active_bookings/.test(errorText(err));
const isReferenceClash = (err: unknown) => {
  const text = errorText(err);
  return /P2002|23505/.test(text) && /reference/.test(text);
};

export async function createBooking(user: User, input: { listingId: string; startAt: Date; durationMinutes: number }): Promise<Booking> {
  if (needsOnboarding(user)) throw new AppError("PROFILE_INCOMPLETE", "Add your name in your profile before booking.");

  const listing = await db.listing.findFirst({
    where: { id: input.listingId, isActive: true },
    include: { provider: { select: { upiVpa: true, upiPayeeName: true, fullName: true } } },
  });
  if (!listing) throw notFound();
  if (!listing.provider.upiVpa) throw new AppError("PROFILE_INCOMPLETE", "This charger can't take bookings right now.");

  const now = new Date();
  const problem = checkBookingRequest({ startAt: input.startAt, durationMinutes: input.durationMinutes, hours: listing, now, config: slotConfig() });
  if (problem) throw new AppError(problem.code, problem.message);

  // Double-click rule: the same user asking for the same slot again gets the booking they already have.
  const findOwnPending = () =>
    db.booking.findFirst({ where: { userId: user.id, listingId: listing.id, startAt: input.startAt, status: "PENDING_PAYMENT" } });
  const existing = await findOwnPending();
  if (existing) return existing;

  const endAt = new Date(input.startAt.getTime() + input.durationMinutes * 60_000);
  const amountPaise = computeAmountPaise(listing.pricePerHourPaise, input.durationMinutes);
  const payeeName = listing.provider.upiPayeeName ?? listing.provider.fullName ?? "Provider";

  for (let attempt = 0; ; attempt++) {
    try {
      const booking = await db.$transaction(async (tx) => {
        const created = await tx.booking.create({
          data: {
            reference: newReference(),
            listingId: listing.id,
            userId: user.id,
            providerId: listing.providerId,
            startAt: input.startAt,
            endAt,
            durationMinutes: input.durationMinutes,
            amountPaise,
            payeeVpa: listing.provider.upiVpa ?? "",
            payeeName,
            paymentExpiresAt: new Date(now.getTime() + env.PAYMENT_WINDOW_MIN * 60_000),
          },
        });
        await tx.bookingEvent.create({
          data: { bookingId: created.id, fromStatus: null, toStatus: "PENDING_PAYMENT", actorType: "USER", actorId: user.id },
        });
        await enqueueEmail(tx, {
          to: user.email,
          template: "BOOKING_CREATED_USER",
          bookingId: created.id,
          params: {
            reference: created.reference,
            listingTitle: listing.title,
            startAt: created.startAt.toISOString(),
            endAt: created.endAt.toISOString(),
            bookingId: created.id,
            amountPaise,
            payeeVpa: created.payeeVpa,
            payeeName,
            paymentWindowMin: env.PAYMENT_WINDOW_MIN,
          },
        });
        return created;
      });
      log.info("booking.created", { bookingId: booking.id, listingId: listing.id });
      return booking;
    } catch (err) {
      if (isOverlapError(err)) {
        const mine = await findOwnPending();
        if (mine) return mine;
        throw new AppError("SLOT_UNAVAILABLE", "That slot was just taken. Pick another time.");
      }
      if (isReferenceClash(err) && attempt < 2) continue;
      throw err;
    }
  }
}

export type BookingViewDto = {
  id: string;
  reference: string;
  status: BookingStatus;
  listingId: string;
  listingTitle: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  amountPaise: number;
  payeeVpa: string;
  payeeName: string;
  paymentExpiresAt: string;
};

/** Visible to the booking's user, the listing's provider, and developers. */
export async function getBookingForViewer(user: User, id: string): Promise<BookingViewDto | null> {
  if (!idSchema.safeParse(id).success) return null;
  const b = await db.booking.findUnique({ where: { id }, include: { listing: { select: { title: true } } } });
  if (!b) return null;
  if (user.role !== "DEVELOPER" && b.userId !== user.id && b.providerId !== user.id) return null;
  return {
    id: b.id,
    reference: b.reference,
    status: b.status,
    listingId: b.listingId,
    listingTitle: b.listing.title,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    durationMinutes: b.durationMinutes,
    amountPaise: b.amountPaise,
    payeeVpa: b.payeeVpa,
    payeeName: b.payeeName,
    paymentExpiresAt: b.paymentExpiresAt.toISOString(),
  };
}
