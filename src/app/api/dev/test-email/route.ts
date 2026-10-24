import { z } from "zod";
import { emailSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { enqueueTestEmail } from "@/server/dev/console";
import { handle, json } from "@/server/http";

const bodySchema = z.object({ to: emailSchema.optional() });

export const POST = handle(async (req) => {
  const dev = await requireRole("DEVELOPER");
  const { to } = bodySchema.parse(await req.json().catch(() => ({})));
  await enqueueTestEmail(dev, to ?? dev.email);
  return json({ ok: true });
});
