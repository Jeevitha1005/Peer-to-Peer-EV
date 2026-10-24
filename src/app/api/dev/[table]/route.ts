import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { DEV_TABLES, listDevTable } from "@/server/dev/console";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";

type Ctx = { params: Promise<{ table: string }> };
const querySchema = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });

// GET /api/dev/{users,listings,bookings,payments,alerts,emails}
export const GET = handle<Ctx>(async (req, { params }) => {
  await requireRole("DEVELOPER");
  const { table } = await params;
  const parsed = z.enum(DEV_TABLES).safeParse(table);
  if (!parsed.success) throw new AppError("NOT_FOUND", `Unknown table. Use one of: ${DEV_TABLES.join(", ")}.`);
  const { limit } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await listDevTable(parsed.data, limit));
});
