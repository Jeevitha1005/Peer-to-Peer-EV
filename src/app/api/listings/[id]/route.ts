import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";
import { getPublicListing } from "@/server/listings/search";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle<Ctx>(async (_req, { params }) => {
  const { id } = await params;
  const listing = await getPublicListing(id);
  if (!listing) throw new AppError("NOT_FOUND", "We couldn't find that charger.");
  return json(listing);
});
