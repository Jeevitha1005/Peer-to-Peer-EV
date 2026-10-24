import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { listProviderBookings } from "@/server/bookings/provider";
import { handle, json } from "@/server/http";

const querySchema = z.object({
  status: z.enum(["PENDING_PAYMENT", "PENDING_VERIFICATION", "CONFIRMED", "COMPLETED", "CANCELLED", "EXPIRED", "PAYMENT_REJECTED"]).optional(),
});

export const GET = handle(async (req) => {
  const user = await requireRole("PROVIDER");
  const { status } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await listProviderBookings(user.id, status));
});
