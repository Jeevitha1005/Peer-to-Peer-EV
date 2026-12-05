import "server-only";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MAX_PHOTO_BYTES, MIN_PHOTO_SHORT_EDGE_PX, PHOTO_TYPES } from "@/lib/constants";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";
import { imageSize, sniffImageType, stripImageMetadata, type ImageType } from "@/server/storage/image-size";

let client: SupabaseClient | null = null;

/** Service-role client: server only, used just for Storage. Database access goes through Prisma. */
function storage() {
  client ??= createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  return client.storage.from(env.SUPABASE_PHOTO_BUCKET);
}

const EXT: Record<(typeof PHOTO_TYPES)[number], string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

export type CheckedPhoto = { bytes: Buffer; type: ImageType };

/** Size, real file type and resolution. Throws PHOTO_TOO_LARGE / PHOTO_TOO_SMALL / VALIDATION_ERROR. */
export async function checkListingPhoto(file: File): Promise<CheckedPhoto> {
  if (file.size > MAX_PHOTO_BYTES) throw new AppError("PHOTO_TOO_LARGE", "That photo is over 5 MB. Pick a smaller one.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniffImageType(bytes);
  if (!type) throw new AppError("VALIDATION_ERROR", "Photos must be JPEG, PNG or WebP images.");
  const size = imageSize(bytes);
  if (!size || Math.min(size.width, size.height) < MIN_PHOTO_SHORT_EDGE_PX) {
    throw new AppError(
      "PHOTO_TOO_SMALL",
      `That photo is too small${size ? ` (${size.width}×${size.height})` : ""}. Use a clear photo at least ${MIN_PHOTO_SHORT_EDGE_PX} px on its short side.`,
    );
  }
  // Never store the uploader's GPS position or camera details, even if the browser resize was skipped.
  return { bytes: stripImageMetadata(bytes, type), type };
}

/**
 * STORAGE_UNAVAILABLE = Supabase Storage couldn't be reached or returned 5xx (retry later);
 * PHOTO_UPLOAD_FAILED = it answered but refused (e.g. missing bucket, bad key).
 */
export async function uploadListingPhoto(listingId: string, photo: CheckedPhoto): Promise<string> {
  const path = `${listingId}/${randomUUID()}.${EXT[photo.type]}`;
  let error: { message: string; name?: string; status?: number } | null;
  try {
    ({ error } = await storage().upload(path, photo.bytes, { contentType: photo.type, upsert: false }));
  } catch (err) {
    error = { message: err instanceof Error ? err.message : String(err), name: "NetworkError" };
  }
  if (!error) return path;
  const status = typeof error.status === "number" ? error.status : Number((error as { statusCode?: string }).statusCode) || undefined;
  const unreachable = error.name === "StorageUnknownError" || error.name === "NetworkError" || (status !== undefined && status >= 500);
  log.error("storage.upload_failed", { listingId, name: error.name, status, message: error.message.slice(0, 200) });
  throw unreachable
    ? new AppError("STORAGE_UNAVAILABLE", "Photo storage isn't reachable right now. Your listing is saved; try the photo again in a minute.")
    : new AppError("PHOTO_UPLOAD_FAILED", "We couldn't save that photo. Try again, or try a different photo.");
}

export async function removeListingPhoto(path: string): Promise<void> {
  const { error } = await storage().remove([path]);
  if (error) throw new Error(`storage remove failed: ${error.message}`);
}

/** The bucket is public, so the URL can be built without a request. Supports local and external URLs. */
export function photoUrl(path: string): string {
  if (path.startsWith("/") || path.startsWith("http://") || path.startsWith("https://")) {
    return path;
  }
  if (path.includes("demo-building") || path.includes("demo-charger") || path.endsWith(".png")) {
    return "/images/locations/green-leaf.svg";
  }
  return `${env.SUPABASE_URL.replace(/\/+$/, "")}/storage/v1/object/public/${env.SUPABASE_PHOTO_BUCKET}/${path}`;
}
