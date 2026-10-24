import { reportListQuerySchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { listReports } from "@/server/reports/service";

/** ?status=OPEN|REVIEWED|DISMISSED|ACTION_TAKEN and ?reason=… are optional filters. */
export const GET = handle(async (req) => {
  await requireRole("DEVELOPER");
  const filter = reportListQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await listReports(filter));
});
