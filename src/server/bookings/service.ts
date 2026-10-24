import "server-only";
import { randomInt } from "node:crypto";
import { DateTime } from "luxon";
import type { Booking, BookingStatus, Prisma, User } from "@/generated/prisma/client";
import { needsOnboarding } from "@/lib/constants";
import { idSchema } from "@/lib/schemas";
import { IST } from "@/lib/time";
import { computeAmountPaise } from "@/server/bookings/pricing";
import { bookingDays, checkBookingRequest, generateSlots, type BookingDay, type Slot, type SlotConfig } from "@/server/bookings/slots";
import { db } from "@/server/db";
import { isOverlapError, isUniqueViolation } from "@/server/db-errors";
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
      if (isUniqueViolation(err, "reference") && attempt < 2) continue;
      throw err;
    }
  }
}

const viewInclude = {
  listing: true,
  user: { select: { fullName: true, email: true } },
  provider: { select: { email: true } },
  payment: { select: { utr: true, status: true, submittedAt: true, verifiedVia: true } },
  events: { orderBy: { createdAt: "asc" }, select: { toStatus: true, actorType: true, reason: true, createdAt: true } },
} as const;

type ViewRow = Prisma.BookingGetPayload<{ include: typeof viewInclude }>;

export type BookingViewDto = {
  id: string;
  reference: string;
  status: BookingStatus;
  viewer: "USER" | "PROVIDER" | "DEVELOPER";
  listingId: string;
  listingTitle: string;
  userName: string;
  startAt: string;
  endAt: string;
  durationMinutes: number;
  amountPaise: number;
  payeeVpa: string;
  payeeName: string;
  createdAt: string;
  paymentExpiresAt: string;
  verificationExpiresAt: string | null;
  confirmedVia: string | null;
  cancelledBy: string | null;
  cancelReason: string | null;
  payment: { utr: string; status: string; submittedAt: string } | null;
  /** Exact spot: only when CONFIRMED or COMPLETED (Security rule 4). */
  location: {
    addressLine: string;
    landmark: string | null;
    city: string;
    pincode: string;
    lat: number;
    lng: number;
    accessInstructions: string;
    providerEmail: string;
  } | null;
  events: { toStatus: BookingStatus; actorType: string; reason: string | null; createdAt: string }[];
  /** Lets the browser correct its clock for the countdown. Rules never use the browser clock. */
  serverNow: string;
};

function toView(b: ViewRow, viewer: BookingViewDto["viewer"]): BookingViewDto {
  const revealed = b.status === "CONFIRMED" || b.status === "COMPLETED";
  return {
    id: b.id,
    reference: b.reference,
    status: b.status,
    viewer,
    listingId: b.listingId,
    listingTitle: b.listing.title,
    userName: b.user.fullName ?? b.user.email,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    durationMinutes: b.durationMinutes,
    amountPaise: b.amountPaise,
    payeeVpa: b.payeeVpa,
    payeeName: b.payeeName,
    createdAt: b.createdAt.toISOString(),
    paymentExpiresAt: b.paymentExpiresAt.toISOString(),
    verificationExpiresAt: b.verificationExpiresAt?.toISOString() ?? null,
    confirmedVia: b.confirmedVia,
    cancelledBy: b.cancelledBy,
    cancelReason: b.cancelReason,
    payment: b.payment ? { utr: b.payment.utr, status: b.payment.status, submittedAt: b.payment.submittedAt.toISOString() } : null,
    location: revealed
      ? {
          addressLine: b.listing.addressLine,
          landmark: b.listing.landmark,
          city: b.listing.city,
          pincode: b.listing.pincode,
          lat: b.listing.lat,
          lng: b.listing.lng,
          accessInstructions: b.listing.accessInstructions,
          providerEmail: b.provider.email,
        }
      : null,
    events: b.events.map((e) => ({ toStatus: e.toStatus, actorType: e.actorType, reason: e.reason, createdAt: e.createdAt.toISOString() })),
    serverNow: new Date().toISOString(),
  };
}

/** Visible to the booking's user, the listing's provider, and developers. Null otherwise. */
export async function getBookingForViewer(user: User, id: string): Promise<BookingViewDto | null> {
  if (!idSchema.safeParse(id).success) return null;
  const b = await db.booking.findUnique({ where: { id }, include: viewInclude });
  if (!b) return null;
  if (b.userId === user.id) return toView(b, "USER");
  if (b.providerId === user.id) return toView(b, "PROVIDER");
  if (user.role === "DEVELOPER") return toView(b, "DEVELOPER");
  return null;
}

export type BookingListItemDto = {
  id: string;
  reference: string;
  status: BookingStatus;
  listingTitle: string;
  startAt: string;
  endAt: string;
  amountPaise: number;
};

export async function listUserBookings(userId: string): Promise<BookingListItemDto[]> {
  const rows = await db.booking.findMany({
    where: { userId },
    orderBy: { startAt: "desc" },
    take: 100,
    include: { listing: { select: { title: true } } },
  });
  return rows.map((b) => ({
    id: b.id,
    reference: b.reference,
    status: b.status,
    listingTitle: b.listing.title,
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    amountPaise: b.amountPaise,
  }));
}
