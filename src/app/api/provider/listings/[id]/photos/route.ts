import { photoKindSchema } from "@/lib/schemas";
import { requireRole } from "@/server/auth/guards";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";
import { addListingPhoto } from "@/server/listings/service";

type Ctx = { params: Promise<{ id: string }> };

export const POST = handle<Ctx>(async (req, { params }) => {
  const user = await requireRole("PROVIDER");
  const { id } = await params;
  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) throw new AppError("VALIDATION_ERROR", "Choose a photo to upload.");
  const kind = photoKindSchema.safeParse(form.get("kind"));
  if (!kind.success) throw new AppError("VALIDATION_ERROR", "Say whether this is a building or a charging-station photo.");
  return json(await addListingPhoto(user, id, file, kind.data), { status: 201 });
});
