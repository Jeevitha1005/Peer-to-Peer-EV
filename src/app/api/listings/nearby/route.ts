import { nearbyQuerySchema } from "@/lib/schemas";
import { handle, json } from "@/server/http";
import { searchNearby } from "@/server/listings/search";

export const GET = handle(async (req) => {
  const q = nearbyQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await searchNearby(q));
});
