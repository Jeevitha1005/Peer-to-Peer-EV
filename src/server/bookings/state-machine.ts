// The ONLY place a booking's status changes (ARCHITECTURE §6). One transaction:
// guarded UPDATE … WHERE status = from, an append-only booking_events row, and the outbox emails.
// No "server-only" import: the worker (tsx) calls this too.
import type { ActorType, Booking, BookingStatus, Prisma, VerifiedVia } from "@/generated/prisma/client";
import { BOOKING_STATUS, isVehicleType, socketLabel } from "@/lib/constants";
import { newToken, sha256 } from "@/server/auth/crypto";
import { db } from "@/server/db";
import { enqueueEmail } from "@/server/email/outbox";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

/** Allowed (from → to) pairs and who may trigger each. Anything else is INVALID_TRANSITION. */
const RULES: Partial<Record<`${BookingStatus}>${BookingStatus}`, ActorType[]>> = {
  "PENDING_PAYMENT>PENDING_VERIFICATION": ["USER"],
  "PENDING_PAYMENT>EXPIRED": ["SYSTEM"],
  "PENDING_PAYMENT>CANCELLED": ["USER"],
  "PENDING_VERIFICATION>CONFIRMED": ["SYSTEM", "PROVIDER"],
  "PENDING_VERIFICATION>PAYMENT_REJECTED": ["PROVIDER"],
  "PENDING_VERIFICATION>EXPIRED": ["SYSTEM"],
  "CONFIRMED>COMPLETED": ["SYSTEM"],
  "CONFIRMED>CANCELLED": ["PROVIDER"],
};

const ACTION_TOKEN_TTL_MS = 24 * 60 * 60_000;

export type TransitionInput = {
  bookingId: string;
  from: BookingStatus;
  to: BookingStatus;
  actor: { type: ActorType; id?: string | null };
  reason?: string;
  /** Required for → CONFIRMED. */
  via?: VerifiedVia;
  /** The bank alert that proved the payment (auto-verify only). */
  bankAlertId?: string;
  metadata?: Prisma.InputJsonObject;
  /** Join a caller's transaction (UTR submit, matcher, action tokens). */
  tx?: Prisma.TransactionClient;
};

export async function transition(input: TransitionInput): Promise<Booking> {
  const { bookingId, from, to, actor } = input;
  const actors = RULES[`${from}>${to}`];
  if (!actors) throw new AppError("INVALID_TRANSITION", `A booking can't go from "${BOOKING_STATUS[from].label}" to "${BOOKING_STATUS[to].label}".`);
  if (!actors.includes(actor.type)) throw new AppError("FORBIDDEN", "You can't make that change to this booking.");
  if (to === "CONFIRMED" && !input.via) throw new Error("transition to CONFIRMED needs `via`");
  if ((to === "PAYMENT_REJECTED" || (from === "CONFIRMED" && to === "CANCELLED")) && !input.reason?.trim()) {
    throw new AppError("VALIDATION_ERROR", "Please give a short reason.");
  }

  const run = async (tx: Prisma.TransactionClient): Promise<Booking> => {
    const now = new Date();
    const current = await tx.booking.findUnique({
      where: { id: bookingId },
      include: { listing: true, user: true, provider: true, payment: true },
    });
    if (!current) throw new AppError("NOT_FOUND", "We couldn't find that booking.");
    if (to === "PENDING_VERIFICATION" && !current.payment) throw new Error("PENDING_VERIFICATION needs a payment row first");

    const data: Prisma.BookingUpdateManyMutationInput = { status: to, version: { increment: 1 } };
    if (to === "PENDING_VERIFICATION") {
      const ttlEnd = now.getTime() + env.VERIFICATION_TTL_HOURS * 60 * 60_000;
      data.verificationExpiresAt = new Date(Math.min(ttlEnd, current.endAt.getTime()));
    }
    if (to === "CONFIRMED") Object.assign(data, { confirmedAt: now, confirmedVia: input.via });
    if (to === "CANCELLED") Object.assign(data, { cancelledBy: actor.type === "USER" ? "USER" : "PROVIDER", cancelReason: input.reason?.trim() || null });
    if (to === "COMPLETED") data.completedAt = now;

    const { count } = await tx.booking.updateMany({ where: { id: bookingId, status: from }, data });
    if (count === 0) {
      throw new AppError("INVALID_TRANSITION", `This booking has already moved on (it's now "${BOOKING_STATUS[current.status].label}").`);
    }

    if (current.payment) {
      if (to === "CONFIRMED") {
        await tx.payment.update({
          where: { id: current.payment.id },
          data: { status: "VERIFIED", verifiedAt: now, verifiedVia: input.via, bankAlertId: input.bankAlertId ?? null },
        });
      } else if (to === "PAYMENT_REJECTED") {
        await tx.payment.update({ where: { id: current.payment.id }, data: { status: "REJECTED" } });
      } else if (to === "EXPIRED" && from === "PENDING_VERIFICATION") {
        await tx.payment.update({ where: { id: current.payment.id }, data: { status: "EXPIRED" } });
      }
    }

    await tx.bookingEvent.create({
      data: {
        bookingId,
        fromStatus: from,
        toStatus: to,
        actorType: actor.type,
        actorId: actor.id ?? null,
        reason: input.reason?.trim() || null,
        metadata: input.metadata,
      },
    });

    // ── Side-effect emails (ARCHITECTURE §6 table) ──
    const slot = {
      reference: current.reference,
      listingTitle: current.listing.title,
      startAt: current.startAt.toISOString(),
      endAt: current.endAt.toISOString(),
    };
    const userName = current.user.fullName ?? current.user.email;

    if (to === "PENDING_VERIFICATION" && current.payment) {
      const confirmToken = newToken();
      const rejectToken = newToken();
      const expiresAt = new Date(now.getTime() + ACTION_TOKEN_TTL_MS);
      await tx.actionToken.createMany({
        data: [
          { tokenHash: sha256(confirmToken), purpose: "CONFIRM_PAYMENT", bookingId, userId: current.providerId, expiresAt },
          { tokenHash: sha256(rejectToken), purpose: "REJECT_PAYMENT", bookingId, userId: current.providerId, expiresAt },
        ],
      });
      await enqueueEmail(tx, {
        to: current.provider.email,
        template: "PAYMENT_CLAIMED_PROVIDER",
        bookingId,
        params: { ...slot, amountPaise: current.amountPaise, utr: current.payment.utr, userName, confirmToken, rejectToken },
      });
    } else if (to === "EXPIRED") {
      await enqueueEmail(tx, { to: current.user.email, template: "BOOKING_EXPIRED_USER", bookingId, params: slot });
    } else if (to === "CONFIRMED" && input.via) {
      const l = current.listing;
      await enqueueEmail(tx, {
        to: current.user.email,
        template: "BOOKING_CONFIRMED_USER",
        bookingId,
        params: {
          ...slot,
          bookingId,
          spot: socketLabel(isVehicleType(current.vehicleType) ? current.vehicleType : "CAR", current.socketNo),
          buildingName: l.buildingName,
          addressLine: l.addressLine,
          landmark: l.landmark,
          city: l.city,
          state: l.state,
          pincode: l.pincode,
          lat: l.lat,
          lng: l.lng,
          accessInstructions: l.accessInstructions,
          providerEmail: current.provider.email,
        },
      });
      await enqueueEmail(tx, {
        to: current.provider.email,
        template: "BOOKING_CONFIRMED_PROVIDER",
        bookingId,
        params: { ...slot, userName, via: input.via },
      });
    } else if (to === "PAYMENT_REJECTED") {
      await enqueueEmail(tx, {
        to: current.user.email,
        template: "PAYMENT_REJECTED_USER",
        bookingId,
        params: { ...slot, amountPaise: current.amountPaise, providerEmail: current.provider.email, reason: input.reason ?? null },
      });
    } else if (to === "CANCELLED" && actor.type === "PROVIDER") {
      await enqueueEmail(tx, {
        to: current.user.email,
        template: "BOOKING_CANCELLED_USER",
        bookingId,
        params: { ...slot, amountPaise: current.amountPaise, reason: input.reason?.trim() ?? "" },
      });
    } else if (to === "COMPLETED" && current.payment) {
      await enqueueEmail(tx, {
        to: current.user.email,
        template: "BOOKING_COMPLETED_USER",
        bookingId,
        params: { ...slot, amountPaise: current.amountPaise, utr: current.payment.utr },
      });
    }

    return tx.booking.findUniqueOrThrow({ where: { id: bookingId } });
  };

  const booking = input.tx ? await run(input.tx) : await db.$transaction(run);
  log.info("booking.transition", { bookingId, from, to, actor: actor.type });
  return booking;
}
