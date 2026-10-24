import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { simulateAlert } from "@/server/bank-alerts/simulate";
import { handle, json } from "@/server/http";
import { idSchema } from "@/lib/schemas";

const bodySchema = z.object({
  utr: z.string().regex(/^\d{12}$/, "The UTR must be 12 digits."),
  amountRupees: z.number().positive().max(5000),
  providerId: idSchema,
});

export const POST = handle(async (req) => {
  const dev = await requireRole("DEVELOPER");
  const body = bodySchema.parse(await req.json());
  return json(await simulateAlert(dev.id, body));
});
