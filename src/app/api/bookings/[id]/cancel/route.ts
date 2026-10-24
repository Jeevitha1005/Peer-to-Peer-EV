import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { cancelBooking } from "@/server/payments/service";

type Ctx = { params: Promise<{ id: string }> };
const bodySchema = z.object({ reason: z.string().trim().max(300).optional() });

export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("USER", "PROVIDER");
  const { id } = await params;
  const { reason } = bodySchema.parse(await req.json().catch(() => ({})));
  return json(await cancelBooking(user, id, reason));
});
