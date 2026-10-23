import { slotsQuerySchema } from "@/lib/schemas";
import { getListingSlots } from "@/server/bookings/service";
import { handle, json } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

/** Without ?date= it returns today's slots plus the list of bookable days. */
export const GET = handle<Ctx>(async (req, { params }) => {
  const { id } = await params;
  const { date } = slotsQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams));
  return json(await getListingSlots(id, date));
});
