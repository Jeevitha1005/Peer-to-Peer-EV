import { listingCreateSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { createListing, listProviderListings } from "@/server/listings/service";
import { parseListingBody } from "@/server/listings/steps";

export const GET = handle(async () => {
  const user = await requireRole("PROVIDER");
  return json(await listProviderListings(user.id));
});

export const POST = handle(async (req) => {
  const user = await requireRole("PROVIDER");
  const body = parseListingBody(listingCreateSchema, await req.json(), null);
  return json(await createListing(user, body), { status: 201 });
});
