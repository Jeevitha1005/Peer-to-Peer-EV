import { requireRole } from "@/server/auth/guards";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";
import { addListingPhoto } from "@/server/listings/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("PROVIDER");
  const { id } = await params;
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw new AppError("VALIDATION_ERROR", "Choose a photo to upload.");
  return json(await addListingPhoto(user, id, file), { status: 201 });
});
