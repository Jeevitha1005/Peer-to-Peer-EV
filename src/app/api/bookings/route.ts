import { bookingCreateSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { createBooking } from "@/server/bookings/service";
import { handle, json } from "@/server/http";

// The client sends listingId, startAt and durationMinutes only. The amount is computed on the server.
export const POST = handle(async (req) => {
  const user = await requireRole("USER");
  const body = bookingCreateSchema.parse(await req.json());
  const booking = await createBooking(user, {
    listingId: body.listingId,
    startAt: new Date(body.startAt),
    durationMinutes: body.durationMinutes,
  });
  return json({ id: booking.id, reference: booking.reference, status: booking.status }, { status: 201 });
});
