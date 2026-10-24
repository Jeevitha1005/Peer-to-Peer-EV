"use client";

import { Building2, ImagePlus, PlugZap, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { api, ApiError, apiUpload } from "@/lib/api";
import {
  MAX_PHOTO_BYTES,
  MAX_PHOTO_EDGE_PX,
  MAX_PHOTOS_PER_KIND,
  MIN_PHOTO_SHORT_EDGE_PX,
  PHOTO_KIND_LABEL,
  PHOTO_KINDS,
  PHOTO_TYPES,
  type PhotoKindName,
} from "@/lib/constants";
import type { PhotoDto } from "@/server/listings/service";

type Props = { listingId: string; photos: PhotoDto[]; onChange: (photos: PhotoDto[]) => void };

const KIND_HINT: Record<PhotoKindName, string> = {
  BUILDING: "The building from the street and the gate or entrance, so a driver new to the area can find it.",
  CHARGER: "The charger or socket itself and the parking bay, clear and in focus.",
};
const KIND_ICON = { BUILDING: Building2, CHARGER: PlugZap } as const;

/** Rejects low-resolution images and scales big phone photos down to a sharp ≤1920 px JPEG before upload. */
async function preparePhoto(file: File): Promise<{ ok: true; file: File } | { ok: false; message: string }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    return { ok: false, message: "We couldn't read that image. Use a JPEG, PNG or WebP photo." };
  }
  const { width, height } = bitmap;
  if (Math.min(width, height) < MIN_PHOTO_SHORT_EDGE_PX) {
    bitmap.close();
    return {
      ok: false,
      message: `That photo is too small (${width}×${height}). Use a clear photo at least ${MIN_PHOTO_SHORT_EDGE_PX} px on its short side — any phone camera photo works.`,
    };
  }
  const scale = Math.min(1, MAX_PHOTO_EDGE_PX / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return file.size <= MAX_PHOTO_BYTES ? { ok: true, file } : { ok: false, message: "That photo is over 5 MB. Pick a smaller one." };
  }
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.88));
  if (!blob) return { ok: false, message: "We couldn't process that photo. Try another one." };
  return { ok: true, file: new File([blob], "photo.jpg", { type: "image/jpeg" }) };
}

export function PhotosStep({ listingId, photos, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [uploadKind, setUploadKind] = useState<PhotoKindName>("BUILDING");
  const [uploading, setUploading] = useState<PhotoKindName | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // Shown inline under the photo group it belongs to (PHOTO_TOO_SMALL, STORAGE_UNAVAILABLE, …).
  const [errors, setErrors] = useState<Partial<Record<PhotoKindName, string>>>({});
  const setKindError = (kind: PhotoKindName, message: string | undefined) => setErrors((e) => ({ ...e, [kind]: message }));

  function pick(kind: PhotoKindName) {
    setUploadKind(kind);
    input.current?.click();
  }

  async function upload(file: File, kind: PhotoKindName) {
    setKindError(kind, undefined);
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
      setKindError(kind, "Photos must be JPEG, PNG or WebP images.");
      return;
    }
    setUploading(kind);
    try {
      const prepared = await preparePhoto(file);
      if (!prepared.ok) {
        setKindError(kind, prepared.message);
        return;
      }
      const form = new FormData();
      form.set("file", prepared.file);
      form.set("kind", kind);
      const photo = await apiUpload<PhotoDto>(`/api/provider/listings/${listingId}/photos`, form);
      onChange([...photos, photo]);
    } catch (err) {
      setKindError(kind, err instanceof ApiError ? err.message : "Upload failed. Try again.");
    } finally {
      setUploading(null);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(photo: PhotoDto) {
    setRemoving(photo.id);
    try {
      await api(`/api/provider/listings/${listingId}/photos/${photo.id}`, { method: "DELETE" });
      onChange(photos.filter((p) => p.id !== photo.id));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't remove the photo. Try again.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <div className="space-y-8">
      <p className="text-sm text-muted-foreground">
        Drivers coming from another area rely on these. Add at least one clear photo of each kind (up to {MAX_PHOTOS_PER_KIND} each). Large photos are
        resized automatically.
      </p>
      {PHOTO_KINDS.map((kind) => {
        const ofKind = photos.filter((p) => p.kind === kind);
        const Icon = KIND_ICON[kind];
        return (
          <section key={kind} aria-labelledby={`photos-${kind}`}>
            <h3 id={`photos-${kind}`} className="flex items-center gap-2 font-semibold">
              <Icon className="size-4 text-primary" strokeWidth={1.75} /> {PHOTO_KIND_LABEL[kind]}
              <span className="text-sm font-normal text-muted-foreground">
                ({ofKind.length}/{MAX_PHOTOS_PER_KIND})
              </span>
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">{KIND_HINT[kind]}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {ofKind.map((p) => (
                <figure key={p.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl border bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element -- Supabase public URL, no Next image optimizer */}
                  <img src={p.url} alt={p.altText} className="size-full object-cover" />
                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => remove(p)}
                    disabled={removing === p.id}
                    aria-label="Remove photo"
                    className="absolute top-2 right-2 size-11 bg-card/90 backdrop-blur"
                  >
                    <Trash2 strokeWidth={1.75} />
                  </Button>
                </figure>
              ))}
              {ofKind.length < MAX_PHOTOS_PER_KIND && (
                <button
                  type="button"
                  onClick={() => pick(kind)}
                  disabled={uploading !== null}
                  className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
                >
                  <ImagePlus className="size-6" strokeWidth={1.75} />
                  {uploading === kind ? "Uploading…" : "Add photo"}
                </button>
              )}
            </div>
            <div className="mt-2">
              <FormError message={errors[kind] ?? null} />
            </div>
          </section>
        );
      })}
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file, uploadKind);
        }}
      />
    </div>
  );
}
