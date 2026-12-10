import { requireRole } from "@/server/auth/guards";
import { db } from "@/server/db";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";

export const POST = handle(async (_req, ctx: { params: Promise<{ id: string }> }) => {
  const user = await requireRole("PROVIDER");
  const { id } = await ctx.params;

  const booking = await db.booking.findUnique({ where: { id } });
  if (!booking) throw new AppError("NOT_FOUND", "Booking not found.");
  if (booking.providerId !== user.id) {
    throw new AppError("FORBIDDEN", "Only the host of this charger can confirm cash received.");
  }
  if (booking.paymentMethod !== "CASH") {
    throw new AppError("VALIDATION_ERROR", "This booking is not a Cash on Arrival booking.");
  }
  if (booking.paymentStatus === "PAID" && booking.status === "COMPLETED") {
    return json({ id: booking.id, status: booking.status, paymentStatus: booking.paymentStatus });
  }

  const now = new Date();
  const updated = await db.$transaction(async (tx) => {
    const b = await tx.booking.update({
      where: { id: booking.id },
      data: {
        paymentStatus: "PAID",
        status: "COMPLETED",
        completedAt: now,
        version: { increment: 1 },
      },
    });
    await tx.bookingEvent.create({
      data: {
        bookingId: booking.id,
        fromStatus: booking.status,
        toStatus: "COMPLETED",
        actorType: "PROVIDER",
        actorId: user.id,
      },
    });
    return b;
  });

  return json({ id: updated.id, status: updated.status, paymentStatus: updated.paymentStatus });
});
