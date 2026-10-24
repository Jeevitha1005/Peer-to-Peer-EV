// Browser-side photo pipeline shared by the listing wizard and /dev/diagnostics: type check → resolution check →
// scale to ≤1920 px JPEG → multipart upload. The server re-checks everything (checkListingPhoto).
import { apiUpload } from "@/lib/api";
import { MAX_PHOTO_BYTES, MAX_PHOTO_EDGE_PX, MIN_PHOTO_SHORT_EDGE_PX, PHOTO_TYPES, type PhotoKindName } from "@/lib/constants";

export type PhotoInfo = { width: number; height: number; bytes: number; type: string };
export type PreparedPhoto =
  | { ok: true; file: File; original: PhotoInfo; resized: PhotoInfo }
  | { ok: false; message: string; original: Omit<PhotoInfo, "width" | "height"> & Partial<PhotoInfo> };

/** Rejects non-JPEG/PNG/WebP and low-resolution images; scales big phone photos down to a sharp ≤1920 px JPEG. */
export async function prepareListingPhoto(file: File): Promise<PreparedPhoto> {
  const original = { bytes: file.size, type: file.type || "unknown" };
  if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
    return { ok: false, message: "Photos must be JPEG, PNG or WebP images.", original };
  }
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, message: "We couldn't read that image. Use a JPEG, PNG or WebP photo.", original };
  }
  const { width, height } = bitmap;
  if (Math.min(width, height) < MIN_PHOTO_SHORT_EDGE_PX) {
    bitmap.close();
    return {
      ok: false,
      message: `That photo is too small (${width}×${height}). Use a clear photo at least ${MIN_PHOTO_SHORT_EDGE_PX} px on its short side — any phone camera photo works.`,
      original: { ...original, width, height },
    };
  }
  const scale = Math.min(1, MAX_PHOTO_EDGE_PX / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file.size <= MAX_PHOTO_BYTES
      ? { ok: true, file, original: { ...original, width, height }, resized: { ...original, width, height } }
      : { ok: false, message: "That photo is over 5 MB. Pick a smaller one.", original: { ...original, width, height } };
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) return { ok: false, message: "We couldn't process that photo. Try another one.", original: { ...original, width, height } };
  return {
    ok: true,
    file: new File([blob], "photo.jpg", { type: "image/jpeg" }),
    original: { ...original, width, height },
    resized: { width: canvas.width, height: canvas.height, bytes: blob.size, type: "image/jpeg" },
  };
}

/** The same multipart request the wizard sends; `endpoint` is the listing's photos URL (or the dev test endpoint). */
export function uploadPreparedPhoto<T>(endpoint: string, file: File, kind: PhotoKindName): Promise<T> {
  const form = new FormData();
  form.set("file", file);
  form.set("kind", kind);
  return apiUpload<T>(endpoint, form);
}
