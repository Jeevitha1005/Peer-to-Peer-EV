import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { submitUtr } from "@/server/payments/service";

type Ctx = { params: Promise<{ id: string }> };
const bodySchema = z.object({ utr: z.string().max(40) });

export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("USER");
  const { id } = await params;
  const { utr } = bodySchema.parse(await req.json());
  const { booking } = await submitUtr(user, id, utr);
  return json(booking);
});
