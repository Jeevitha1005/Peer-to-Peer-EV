import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { clientIp, handle, json } from "@/server/http";
import { submitUtr } from "@/server/payments/service";
import { HOUR_MS, rateLimit } from "@/server/rate-limit";

type Ctx = { params: Promise<{ id: string }> };
const bodySchema = z.object({ utr: z.string().max(40) });

export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("USER");
  // Every attempt counts (also wrong or already-used UTRs), so nobody can probe which UTRs exist.
  rateLimit(`utr:user:${user.id}`, 5, HOUR_MS, "Too many UTR attempts. Please wait an hour or ask the provider to confirm.");
  const ip = clientIp(req.headers);
  if (ip) rateLimit(`utr:ip:${ip}`, 20, HOUR_MS, "Too many UTR attempts from this network. Please try again later.");
  const { id } = await params;
  const { utr } = bodySchema.parse(await req.json());
  const { booking } = await submitUtr(user, id, utr);
  return json(booking);
});
