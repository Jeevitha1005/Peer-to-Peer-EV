import "server-only";
import type { User } from "@/generated/prisma/client";
import { sha256 } from "@/server/auth/crypto";
import { matchPendingPayment } from "@/server/bank-alerts/matcher";
import { getBookingForViewer, type BookingViewDto } from "@/server/bookings/service";
import { transition } from "@/server/bookings/state-machine";
import { db } from "@/server/db";
import { isUniqueViolation } from "@/server/db-errors";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";
import { idSchema } from "@/lib/schemas";

const notFound = () => new AppError("NOT_FOUND", "We couldn't find that booking.");

async function findBooking(id: string) {
  if (!idSchema.safeParse(id).success) throw notFound();
  const b = await db.booking.findUnique({ where: { id } });
  if (!b) throw notFound();
  return b;
}

async function view(user: User, id: string): Promise<BookingViewDto> {
  const dto = await getBookingForViewer(user, id);
  if (!dto) throw notFound();
  return dto;
}

/** ARCHITECTURE §8.2. Returns the payment id so the caller can run the matcher. */
export async function submitUtr(user: User, bookingId: string, raw: string): Promise<{ booking: BookingViewDto; paymentId: string }> {
  const utr = raw.replace(/\s+/g, "");
  if (!/^[0-9]{12}$/.test(utr)) throw new AppError("UTR_INVALID_FORMAT", "That UTR must be exactly 12 digits.");

  const booking = await findBooking(bookingId);
  if (booking.userId !== user.id) throw notFound();
  if (booking.status !== "PENDING_PAYMENT") {
    throw new AppError("INVALID_TRANSITION", "A UTR can only be added while the booking is waiting for payment.");
  }
  if (Date.now() > booking.paymentExpiresAt.getTime()) {
    throw new AppError("PAYMENT_WINDOW_EXPIRED", "The payment window has closed. Please book the slot again.");
  }

  let paymentId: string;
  try {
    paymentId = await db.$transaction(async (tx) => {
      const payment = await tx.payment.create({ data: { bookingId, utr, amountPaise: booking.amountPaise } });
      await transition({ tx, bookingId, from: "PENDING_PAYMENT", to: "PENDING_VERIFICATION", actor: { type: "USER", id: user.id } });
      return payment.id;
    });
  } catch (err) {
    if (isUniqueViolation(err, "utr")) throw new AppError("UTR_ALREADY_USED", "That UTR has already been used for another booking.");
    if (isUniqueViolation(err, "booking_id") || isUniqueViolation(err, "bookingId")) throw new AppError("INVALID_TRANSITION", "A UTR was already submitted for this booking.");
    throw err;
  }
  log.info("payment.utr_submitted", { bookingId, paymentId });

  // The bank's credit email may have arrived before the UTR did.
  try {
    await matchPendingPayment(paymentId);
  } catch (err) {
    log.warn("payment.match_failed", { paymentId, error: err instanceof Error ? err.message : String(err) });
  }
  return { booking: await view(user, bookingId), paymentId };
}

/** USER: unpaid bookings only. PROVIDER: confirmed bookings, with a reason (they refund on UPI). */
export async function cancelBooking(user: User, bookingId: string, reason?: string): Promise<BookingViewDto> {
  const booking = await findBooking(bookingId);
  if (user.role === "USER" && booking.userId === user.id) {
    if (booking.status !== "PENDING_PAYMENT") {
      throw new AppError("INVALID_TRANSITION", "Only unpaid bookings can be cancelled here. Email the provider about a paid booking.");
    }
    // The reason is optional for drivers; PAYEE_MISMATCH_CANCEL_REASON lets them report the provider afterwards.
    await transition({ bookingId, from: "PENDING_PAYMENT", to: "CANCELLED", actor: { type: "USER", id: user.id }, reason });
  } else if (user.role === "PROVIDER" && booking.providerId === user.id) {
    if (booking.status !== "CONFIRMED") throw new AppError("INVALID_TRANSITION", "Only confirmed bookings can be cancelled by the provider.");
    if (!reason || reason.trim().length < 3) throw new AppError("VALIDATION_ERROR", "Tell the driver why you're cancelling.");
    await transition({ bookingId, from: "CONFIRMED", to: "CANCELLED", actor: { type: "PROVIDER", id: user.id }, reason });
  } else {
    throw notFound();
  }
  return view(user, bookingId);
}

async function ownPendingVerification(user: User, bookingId: string) {
  const booking = await findBooking(bookingId);
  if (booking.providerId !== user.id) throw notFound();
  if (booking.status !== "PENDING_VERIFICATION") throw new AppError("INVALID_TRANSITION", "This payment has already been handled.");
  return booking;
}

export async function providerConfirmPayment(user: User, bookingId: string): Promise<BookingViewDto> {
  await ownPendingVerification(user, bookingId);
  await transition({
    bookingId,
    from: "PENDING_VERIFICATION",
    to: "CONFIRMED",
    actor: { type: "PROVIDER", id: user.id },
    via: "PROVIDER_DASHBOARD",
  });
  return view(user, bookingId);
}

export async function providerRejectPayment(user: User, bookingId: string, reason: string): Promise<BookingViewDto> {
  await ownPendingVerification(user, bookingId);
  await transition({ bookingId, from: "PENDING_VERIFICATION", to: "PAYMENT_REJECTED", actor: { type: "PROVIDER", id: user.id }, reason });
  return view(user, bookingId);
}

// ── One-click email links (/a/<token>). GET only reads; POST acts. Single use, 24 h, stored as sha256. ──

export type ActionTokenInfo = {
  purpose: "CONFIRM_PAYMENT" | "REJECT_PAYMENT";
  usable: boolean;
  problem: string | null;
  reference: string;
  listingTitle: string;
  userName: string;
  amountPaise: number;
  utr: string | null;
  status: string;
};

async function loadToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(token)) return null;
  return db.actionToken.findUnique({
    where: { tokenHash: sha256(token) },
    include: { booking: { include: { listing: { select: { title: true } }, user: { select: { fullName: true, email: true } }, payment: { select: { utr: true } } } } },
  });
}

export async function getActionTokenInfo(token: string): Promise<ActionTokenInfo | null> {
  const t = await loadToken(token);
  if (!t) return null;
  const problem = t.usedAt
    ? "This link was already used."
    : t.expiresAt.getTime() < Date.now()
      ? "This link has expired. Use the dashboard instead."
      : t.booking.status !== "PENDING_VERIFICATION"
        ? "This payment has already been handled."
        : null;
  return {
    purpose: t.purpose,
    usable: problem === null,
    problem,
    reference: t.booking.reference,
    listingTitle: t.booking.listing.title,
    userName: t.booking.user.fullName ?? t.booking.user.email,
    amountPaise: t.booking.amountPaise,
    utr: t.booking.payment?.utr ?? null,
    status: t.booking.status,
  };
}

export async function redeemActionToken(token: string): Promise<{ ok: true; bookingReference: string; result: "CONFIRMED" | "PAYMENT_REJECTED" }> {
  const t = await loadToken(token);
  const invalid = () => new AppError("TOKEN_INVALID", "This link is no longer valid. Open your Plugo dashboard instead.");
  const used = () => new AppError("TOKEN_INVALID", "This link was already used.");
  if (!t) throw invalid();
  if (t.usedAt) throw used();
  if (t.expiresAt.getTime() < Date.now()) throw new AppError("TOKEN_INVALID", "This link has expired. Use the dashboard instead.");
  // Bound to the booking's provider: the token's provider must still be the one who owns this booking.
  if (t.booking.providerId !== t.userId) throw invalid();

  const result = t.purpose === "CONFIRM_PAYMENT" ? "CONFIRMED" : "PAYMENT_REJECTED";
  await db.$transaction(async (tx) => {
    const claimed = await tx.actionToken.updateMany({ where: { id: t.id, usedAt: null }, data: { usedAt: new Date() } });
    if (claimed.count === 0) throw used();
    // One click decides it: the sibling link (confirm ↔ reject) dies too.
    await tx.actionToken.updateMany({ where: { bookingId: t.bookingId, usedAt: null }, data: { usedAt: new Date() } });
    await transition({
      tx,
      bookingId: t.bookingId,
      from: "PENDING_VERIFICATION",
      to: result,
      actor: { type: "PROVIDER", id: t.userId },
      ...(result === "CONFIRMED" ? { via: "PROVIDER_EMAIL_LINK" as const } : { reason: "Marked as not received from the email link." }),
    });
  });
  log.info("payment.action_token_used", { bookingId: t.bookingId, result });
  return { ok: true, bookingReference: t.booking.reference, result };
}
