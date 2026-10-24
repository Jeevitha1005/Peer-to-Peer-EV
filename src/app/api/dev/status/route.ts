import { requireRole } from "@/server/auth/guards";
import { getDevStatus } from "@/server/dev/console";
import { handle, json } from "@/server/http";

export const GET = handle(async () => {
  await requireRole("DEVELOPER");
  return json(await getDevStatus());
});
