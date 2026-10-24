import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { providerRejectPayment } from "@/server/payments/service";

type Ctx = { params: Promise<{ id: string }> };
const bodySchema = z.object({ reason: z.string().trim().min(3, "Tell the driver what you saw (at least 3 characters).").max(300) });

export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("PROVIDER");
  const { id } = await params;
  const { reason } = bodySchema.parse(await req.json());
  return json(await providerRejectPayment(user, id, reason));
});
