import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { db } from "@/server/db";
import { handle, json } from "@/server/http";

const querySchema = z.object({ limit: z.coerce.number().int().min(1).max(200).default(50) });

export const GET = handle(async (req) => {
  await requireRole("DEVELOPER");
  const { limit } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await db.bankAlert.findMany({ orderBy: { createdAt: "desc" }, take: limit }));
});
