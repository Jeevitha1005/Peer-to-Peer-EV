import { requireRole } from "@/server/auth/guards";
import { seedDemoData } from "@/server/dev/seed";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";

export const POST = handle(async () => {
  await requireRole("DEVELOPER");
  if (!env.DEV_TOOLS_ENABLED) throw new AppError("DEV_TOOLS_DISABLED", "Developer tools are turned off (DEV_TOOLS_ENABLED=false).");
  return json({ ok: true, ...(await seedDemoData()) });
});
