import { bookingCreateSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { listProviderBookings } from "@/server/bookings/provider";
import { createBooking, listUserBookings } from "@/server/bookings/service";
import { db } from "@/server/db";
import { handle, json } from "@/server/http";

export const GET = handle(async () => {
  const user = await requireRole();
  if (user.role === "USER") return json(await listUserBookings(user.id));
  if (user.role === "PROVIDER") return json(await listProviderBookings(user.id));
  const rows = await db.booking.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { listing: { select: { title: true } } } });
  return json(rows.map((b) => ({ id: b.id, reference: b.reference, status: b.status, listingTitle: b.listing.title, startAt: b.startAt, endAt: b.endAt, amountPaise: b.amountPaise })));
});

// The client sends listingId, vehicleType, startAt and durationMinutes only. The amount and socket are chosen on the server.
export const POST = handle(async (req) => {
  const user = await requireRole("USER", "PROVIDER");
  const body = bookingCreateSchema.parse(await req.json());
  const booking = await createBooking(user, {
    listingId: body.listingId,
    vehicleType: body.vehicleType,
    startAt: new Date(body.startAt),
    durationMinutes: body.durationMinutes,
    paymentMethod: body.paymentMethod,
  });
  return json({ id: booking.id, reference: booking.reference, status: booking.status }, { status: 201 });
});
