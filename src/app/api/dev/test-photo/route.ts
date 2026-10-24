import { requireRole } from "@/server/auth/guards";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { handle, json } from "@/server/http";
import { checkListingPhoto, photoUrl, uploadListingPhoto } from "@/server/storage/photos";

/** /dev/diagnostics camera test: the same server checks and Storage upload as a listing photo, under dev-diagnostics/. */
export const POST = handle(async (req) => {
  await requireRole("DEVELOPER");
  if (!env.DEV_TOOLS_ENABLED) throw new AppError("DEV_TOOLS_DISABLED", "Developer tools are turned off (DEV_TOOLS_ENABLED=false).");
  const file = (await req.formData()).get("file");
  if (!(file instanceof File)) throw new AppError("VALIDATION_ERROR", "Choose a photo to upload.");
  const started = Date.now();
  const checked = await checkListingPhoto(file);
  const path = await uploadListingPhoto("dev-diagnostics", checked);
  return json({ url: photoUrl(path), bytes: checked.bytes.length, ms: Date.now() - started }, { status: 201 });
});
