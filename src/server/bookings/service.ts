import "server-only";
import { randomInt } from "node:crypto";
import { DateTime } from "luxon";
import type { Booking, BookingStatus, Prisma, User } from "@/generated/prisma/client";
import {
  isVehicleType,
  needsOnboarding,
  socketCount,
  socketLabel,
  type ReportReasonName,
  type ReportStatusName,
  type VehicleType,
} from "@/lib/constants";
import { completenessOf } from "@/lib/listing-completeness";
import { idSchema } from "@/lib/schemas";
import { IST } from "@/lib/time";
import { computeAmountPaise } from "@/server/bookings/pricing";
import {
  bookingDays,
  checkBookingRequest,
  freeSocketNumbers,
  generateSlots,
  type BookingDay,
  type Slot,
  type SlotConfig,
  type SocketBusy,
} from "@/server/bookings/slots";
import { db } from "@/server/db";
import { isOverlapError, isUniqueViolation } from "@/server/db-errors";
import { enqueueEmail } from "@/server/email/outbox";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";
import { reportableReasons } from "@/server/reports/eligibility";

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
const MAX_BOOKINGS_PER_HOUR = 10;

const completenessSelect = {
  buildingName: true,
  addressLine: true,
  city: true,
  state: true,
  pincode: true,
  lat: true,
  lng: true,
  photos: { select: { kind: true } },
} as const;

/** Old listings without the full address or photos stay saved but can't be booked (same rule as search). */
function assertBookable(l: Parameters<typeof completenessOf>[0]) {
  if (!completenessOf(l).complete) throw new AppError("LISTING_INCOMPLETE", "This charger isn't taking bookings right now.");
}

const noSockets = (vehicle: VehicleType) =>
  new AppError("VALIDATION_ERROR", vehicle === "CAR" ? "This charger has no car sockets." : "This charger has no scooter charging points.");

/** Active bookings per socket (index 0 = socket 1) for one vehicle type, overlapping [from, to). */
async function busyBySocket(listingId: string, vehicle: VehicleType, count: number, from: Date, to: Date): Promise<SocketBusy> {
  const busy = await db.booking.findMany({
    where: { listingId, vehicleType: vehicle, status: { in: ACTIVE_BOOKING_STATUSES }, startAt: { lt: to }, endAt: { gt: from } },
    select: { startAt: true, endAt: true, socketNo: true },
  });
  return Array.from({ length: count }, (_, i) => busy.filter((b) => b.socketNo === i + 1));
}

export async function getListingSlots(
  listingId: string,
  vehicle: VehicleType,
  date: string | undefined,
): Promise<{ date: string; days: BookingDay[]; slots: Slot[]; pricePerHourPaise: number; sockets: number }> {
  if (!idSchema.safeParse(listingId).success) throw notFound();
  const listing = await db.listing.findFirst({
    where: { id: listingId, isActive: true },
    select: { openMinute: true, closeMinute: true, openDays: true, pricePerHourPaise: true, carSockets: true, scooterPoints: true, ...completenessSelect },
  });
  if (!listing) throw notFound();
  assertBookable(listing);
  const count = socketCount(listing, vehicle);
  if (count === 0) throw noSockets(vehicle);

  const now = new Date();
  const day = date ? DateTime.fromISO(date, { zone: IST }) : DateTime.fromJSDate(now).setZone(IST);
  if (!day.isValid) throw new AppError("VALIDATION_ERROR", "Use a date like 2026-10-24.");
  const dayStart = day.startOf("day");
  const sockets = await busyBySocket(listingId, vehicle, count, dayStart.toJSDate(), dayStart.plus({ days: 1 }).toJSDate());

  const isoDate = dayStart.toISODate() ?? "";
  return {
    date: isoDate,
    days: bookingDays(now, listing, env.BOOKING_HORIZON_DAYS),
    slots: generateSlots({ date: isoDate, hours: listing, sockets, now, config: slotConfig() }),
    pricePerHourPaise: listing.pricePerHourPaise,
    sockets: count,
  };
}

const REF_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
function newReference(): string {
  let ref = "PLG-";
  for (let i = 0; i < 6; i++) ref += REF_ALPHABET[randomInt(REF_ALPHABET.length)];
  return ref;
}

export async function createBooking(
  user: User,
  input: { listingId: string; vehicleType: VehicleType; startAt: Date; durationMinutes: number; paymentMethod?: "UPI" | "CASH" },
): Promise<Booking> {
  if (needsOnboarding(user)) throw new AppError("PROFILE_INCOMPLETE", "Add your name in your profile before booking.");
  // 10 bookings per hour per driver (DB count, survives restarts): stops one account from holding every slot.
  const lastHour = await db.booking.count({ where: { userId: user.id, createdAt: { gte: new Date(Date.now() - 60 * 60_000) } } });
  if (lastHour >= MAX_BOOKINGS_PER_HOUR) throw new AppError("RATE_LIMITED", "You've made a lot of bookings in the last hour. Please try again later.");

  const listing = await db.listing.findFirst({
    where: { id: input.listingId, isActive: true },
    include: { provider: { select: { upiVpa: true, upiPayeeName: true, fullName: true } }, photos: { select: { kind: true } } },
  });
  if (!listing) throw notFound();
  if (listing.providerId === user.id) {
    throw new AppError("FORBIDDEN", "You cannot book your own charger.");
  }
  assertBookable(listing);
  if (!listing.provider.upiVpa) throw new AppError("PROFILE_INCOMPLETE", "This charger can't take bookings right now.");
  const count = socketCount(listing, input.vehicleType);
  if (count === 0) throw noSockets(input.vehicleType);

  const now = new Date();
  const problem = checkBookingRequest({ startAt: input.startAt, durationMinutes: input.durationMinutes, hours: listing, now, config: slotConfig() });
  if (problem) throw new AppError(problem.code, problem.message);

  // Double-click rule: the same user asking for the same slot again gets the booking they already have.
  const findOwnPending = () =>
    db.booking.findFirst({
      where: { userId: user.id, listingId: listing.id, vehicleType: input.vehicleType, startAt: input.startAt, status: "PENDING_PAYMENT" },
    });
  const existing = await findOwnPending();
  if (existing) return existing;

  const endAt = new Date(input.startAt.getTime() + input.durationMinutes * 60_000);
  const amountPaise = computeAmountPaise(listing.pricePerHourPaise, input.durationMinutes);
  const payeeName = listing.provider.upiPayeeName ?? listing.provider.fullName ?? "Provider";
  const taken = () => new AppError("SLOT_UNAVAILABLE", "That slot was just taken. Pick another time.");

  // Try each socket that looks free; if another driver grabs it first, the exclusion constraint (23P01) sends us to the next.
  const candidates = freeSocketNumbers(await busyBySocket(listing.id, input.vehicleType, count, input.startAt, endAt), input.startAt, endAt);
  if (candidates.length === 0) throw taken();

  for (let attempt = 0, socket = 0; ; attempt++) {
    const socketNo = candidates[socket]!;
    try {
      const booking = await db.$transaction(async (tx) => {
        const isCash = input.paymentMethod === "CASH";
        const created = await tx.booking.create({
          data: {
            reference: newReference(),
            listingId: listing.id,
            userId: user.id,
            providerId: listing.providerId,
            vehicleType: input.vehicleType,
            socketNo,
            startAt: input.startAt,
            endAt,
            durationMinutes: input.durationMinutes,
            amountPaise,
            payeeVpa: listing.provider.upiVpa ?? "",
            payeeName,
            status: isCash ? "CONFIRMED" : "PENDING_PAYMENT",
            confirmedAt: isCash ? now : null,
            paymentMethod: isCash ? "CASH" : "UPI",
            paymentStatus: isCash ? "CASH_ON_ARRIVAL" : "PENDING",
            paymentExpiresAt: new Date(now.getTime() + env.PAYMENT_WINDOW_MIN * 60_000),
          },
        });
        await tx.bookingEvent.create({
          data: {
            bookingId: created.id,
            fromStatus: null,
            toStatus: isCash ? "CONFIRMED" : "PENDING_PAYMENT",
            actorType: "USER",
            actorId: user.id,
          },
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
            spot: socketLabel(input.vehicleType, socketNo),
          },
        });
        return created;
      });
      log.info("booking.created", { bookingId: booking.id, listingId: listing.id, socketNo });
      return booking;
    } catch (err) {
      if (isOverlapError(err)) {
        const mine = await findOwnPending();
        if (mine) return mine;
        if (++socket < candidates.length) continue;
        throw taken();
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
  review: { select: { rating: true, comment: true } },
  // Only the booking's own driver can report, so these are always theirs.
  reports: { select: { reason: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 1 },
} as const;

const vehicleOf = (b: { vehicleType: string }): VehicleType => (isVehicleType(b.vehicleType) ? b.vehicleType : "CAR");

type ViewRow = Prisma.BookingGetPayload<{ include: typeof viewInclude }>;

export type BookingViewDto = {
  id: string;
  reference: string;
  status: BookingStatus;
  paymentMethod: string;
  paymentStatus: string;
  viewer: "USER" | "PROVIDER" | "DEVELOPER";
  listingId: string;
  listingTitle: string;
  userName: string;
  vehicleType: VehicleType;
  /** "Car socket 2" / "Scooter point 1". */
  spot: string;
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
    buildingName: string;
    addressLine: string;
    landmark: string | null;
    city: string;
    state: string;
    pincode: string;
    lat: number;
    lng: number;
    accessInstructions: string;
    providerEmail: string;
  } | null;
  events: { toStatus: BookingStatus; actorType: string; reason: string | null; createdAt: string }[];
  review: { rating: number; comment: string } | null;
  /** The driver can rate a COMPLETED booking once. */
  canReview: boolean;
  /** Reasons the driver may report the provider for right now ([] = no "Report a problem" button). */
  reportableReasons: ReportReasonName[];
  /** The driver's own report, if they filed one (USER viewer only). */
  report: { reason: ReportReasonName; status: ReportStatusName; createdAt: string } | null;
  /** Lets the browser correct its clock for the countdown. Rules never use the browser clock. */
  serverNow: string;
};

function toView(b: ViewRow, viewer: BookingViewDto["viewer"]): BookingViewDto {
  const revealed = b.status === "CONFIRMED" || b.status === "COMPLETED";
  return {
    id: b.id,
    reference: b.reference,
    status: b.status,
    paymentMethod: b.paymentMethod,
    paymentStatus: b.paymentStatus,
    viewer,
    listingId: b.listingId,
    listingTitle: b.listing.title,
    userName: b.user.fullName ?? b.user.email,
    vehicleType: vehicleOf(b),
    spot: socketLabel(vehicleOf(b), b.socketNo),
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
          buildingName: b.listing.buildingName,
          addressLine: b.listing.addressLine,
          landmark: b.listing.landmark,
          city: b.listing.city,
          state: b.listing.state,
          pincode: b.listing.pincode,
          lat: b.listing.lat,
          lng: b.listing.lng,
          accessInstructions: b.listing.accessInstructions,
          providerEmail: b.provider.email,
        }
      : null,
    events: b.events.map((e) => ({ toStatus: e.toStatus, actorType: e.actorType, reason: e.reason, createdAt: e.createdAt.toISOString() })),
    review: b.review,
    canReview: viewer === "USER" && b.status === "COMPLETED" && !b.review,
    reportableReasons: viewer === "USER" && b.reports.length === 0 ? reportableReasons({ ...b, hasPayment: Boolean(b.payment) }, new Date()) : [],
    report:
      viewer === "USER" && b.reports[0] ? { reason: b.reports[0].reason, status: b.reports[0].status, createdAt: b.reports[0].createdAt.toISOString() } : null,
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
  spot: string;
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
    spot: socketLabel(vehicleOf(b), b.socketNo),
    startAt: b.startAt.toISOString(),
    endAt: b.endAt.toISOString(),
    amountPaise: b.amountPaise,
  }));
}

/** Only the driver of a COMPLETED booking can rate it, once. Reviews are the trust signal shown on listings. */
export async function createReview(user: User, bookingId: string, input: { rating: number; comment: string }): Promise<BookingViewDto> {
  const view = await getBookingForViewer(user, bookingId);
  if (!view || view.viewer !== "USER") throw new AppError("NOT_FOUND", "We couldn't find that booking.");
  if (!view.canReview) {
    throw new AppError("INVALID_TRANSITION", view.review ? "You've already reviewed this booking." : "You can review a booking once it's completed.");
  }
  try {
    await db.review.create({ data: { bookingId, listingId: view.listingId, rating: input.rating, comment: input.comment } });
  } catch (err) {
    if (isUniqueViolation(err, "booking_id")) throw new AppError("INVALID_TRANSITION", "You've already reviewed this booking.");
    throw err;
  }
  log.info("review.created", { bookingId, rating: input.rating });
  return (await getBookingForViewer(user, bookingId))!;
}
