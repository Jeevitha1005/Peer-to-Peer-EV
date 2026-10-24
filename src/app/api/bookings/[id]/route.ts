import { requireRole } from "@/server/auth/guards";
import { getBookingForViewer } from "@/server/bookings/service";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

// Polled every 5 s by the booking page (quick tunnels don't support SSE).
export const GET = handle<Ctx>(async (_req, { params }) => {
  const user = await requireRole();
  const { id } = await params;
  const booking = await getBookingForViewer(user, id);
  if (!booking) throw new AppError("NOT_FOUND", "We couldn't find that booking.");
  return json(booking);
});
