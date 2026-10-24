import { listingUpdateSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { updateListing } from "@/server/listings/service";
import { parseListingBody } from "@/server/listings/steps";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("PROVIDER");
  const { id } = await params;
  const body = parseListingBody(listingUpdateSchema, await req.json(), id);
  return json(await updateListing(user, id, body));
});
