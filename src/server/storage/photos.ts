import "server-only";
import { randomUUID } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { MAX_PHOTO_BYTES, PHOTO_TYPES } from "@/lib/constants";
import { env } from "@/server/env";
import { AppError } from "@/server/errors";
import { log } from "@/server/log";

let client: SupabaseClient | null = null;

/** Service-role client: server only, used just for Storage. Database access goes through Prisma. */
function storage() {
  client ??= createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
  return client.storage.from(env.SUPABASE_PHOTO_BUCKET);
}

const EXT: Record<(typeof PHOTO_TYPES)[number], string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

/** Check the real file signature, not just the browser-supplied type. */
function sniff(bytes: Buffer): (typeof PHOTO_TYPES)[number] | null {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("hex") === "89504e47") return "image/png";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

export async function uploadListingPhoto(listingId: string, file: File): Promise<string> {
  if (file.size > MAX_PHOTO_BYTES) throw new AppError("VALIDATION_ERROR", "That photo is over 5 MB. Pick a smaller one.");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = sniff(bytes);
  if (!type) throw new AppError("VALIDATION_ERROR", "Photos must be JPEG, PNG or WebP images.");

  const path = `${listingId}/${randomUUID()}.${EXT[type]}`;
  const { error } = await storage().upload(path, bytes, { contentType: type, upsert: false });
  if (error) {
    log.error("storage.upload_failed", { listingId, error: error.message });
    throw new AppError("INTERNAL", "We couldn't save that photo just now. Please try again in a moment.");
  }
  return path;
}

export async function removeListingPhoto(path: string): Promise<void> {
  const { error } = await storage().remove([path]);
  if (error) throw new Error(`storage remove failed: ${error.message}`);
}

/** The bucket is public, so the URL can be built without a request. */
export function photoUrl(path: string): string {
  return `${env.SUPABASE_URL.replace(/\/+$/, "")}/storage/v1/object/public/${env.SUPABASE_PHOTO_BUCKET}/${path}`;
}
