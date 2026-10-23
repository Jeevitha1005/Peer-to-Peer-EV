import { z } from "zod";
import { requireRole } from "@/server/auth/guards";
import { geoReverse } from "@/server/geo/nominatim";
import { handle, json } from "@/server/http";

const querySchema = z.object({ lat: z.coerce.number().min(-90).max(90), lng: z.coerce.number().min(-180).max(180) });

export const GET = handle(async (req) => {
  await requireRole("PROVIDER");
  const { lat, lng } = querySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await geoReverse(lat, lng));
});
