import { requireRole } from "@/server/auth/guards";
import { resetDemoData } from "@/server/dev/console";
import { handle, json } from "@/server/http";

export const POST = handle(async () => {
  const dev = await requireRole("DEVELOPER");
  await resetDemoData(dev.id);
  return json({ ok: true });
});
