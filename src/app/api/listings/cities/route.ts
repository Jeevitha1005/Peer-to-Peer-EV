import { citiesQuerySchema } from "@/lib/schemas";
import { handle, json } from "@/server/http";
import { listCities } from "@/server/listings/search";

/** Cities with live listings for a vehicle type, so travellers can browse chargers outside their area. */
export const GET = handle(async (req) => {
  const { vehicle } = citiesQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await listCities(vehicle));
});
