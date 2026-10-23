import { requireRole } from "@/server/auth/guards";
import { handle, json } from "@/server/http";
import { deleteListingPhoto } from "@/server/listings/service";

type Ctx = { params: Promise<{ id: string; photoId: string }> };

export const DELETE = handle<Ctx>(async (_req, { params }) => {
  const user = await requireRole("PROVIDER");
  const { id, photoId } = await params;
  await deleteListingPhoto(user, id, photoId);
  return json({ ok: true });
});
