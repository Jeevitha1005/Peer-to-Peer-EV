import { z } from "zod";
import { geoSearch } from "@/server/geo/nominatim";
import { handle, json } from "@/server/http";

const querySchema = z.object({ q: z.string().trim().min(3, "Type at least 3 characters to search.").max(200) });

// Public: the /search page uses it too. Nominatim calls are throttled to 1/s and cached server-side.
export const GET = handle(async (req) => {
  const { q } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await geoSearch(q));
});
