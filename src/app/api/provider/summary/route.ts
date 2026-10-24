import { requireRole } from "@/server/auth/guards";
import { providerSummary } from "@/server/bookings/provider";
import { handle, json } from "@/server/http";

export const GET = handle(async () => {
  const user = await requireRole("PROVIDER");
  return json(await providerSummary(user.id));
});
