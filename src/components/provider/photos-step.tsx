"use client";

import { Building2, Camera, ImagePlus, PlugZap, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";
import { MAX_PHOTOS_PER_KIND, PHOTO_KIND_LABEL, PHOTO_KINDS, PHOTO_TYPES, type PhotoKindName } from "@/lib/constants";
import { prepareListingPhoto, uploadPreparedPhoto } from "@/lib/photo-prepare";
import type { PhotoDto } from "@/server/listings/service";

type Props = { listingId: string; photos: PhotoDto[]; onChange: (photos: PhotoDto[]) => void };

const KIND_HINT: Record<PhotoKindName, string> = {
  BUILDING: "The building from the street and the gate or entrance, so a driver new to the area can find it.",
  CHARGER: "The charger or socket itself and the parking bay, clear and in focus.",
};
const KIND_ICON = { BUILDING: Building2, CHARGER: PlugZap } as const;

export function PhotosStep({ listingId, photos, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const [uploadKind, setUploadKind] = useState<PhotoKindName>("BUILDING");
  const [uploading, setUploading] = useState<PhotoKindName | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);
  // Shown inline under the photo group it belongs to (PHOTO_TOO_SMALL, STORAGE_UNAVAILABLE, …).
  const [errors, setErrors] = useState<Partial<Record<PhotoKindName, string>>>({});
  const setKindError = (kind: PhotoKindName, message: string | undefined) => setErrors((e) => ({ ...e, [kind]: message }));

  function pick(kind: PhotoKindName, source: "camera" | "gallery") {
    setUploadKind(kind);
    (source === "camera" ? camera : input).current?.click();
  }

  async function upload(file: File, kind: PhotoKindName) {
    setKindError(kind, undefined);
    setUploading(kind);
    try {
      const prepared = await prepareListingPhoto(file);
      if (!prepared.ok) {
        setKindError(kind, prepared.message);
        return;
      }
      const photo = await uploadPreparedPhoto<PhotoDto>(`/api/provider/listings/${listingId}/photos`, prepared.file, kind);
      onChange([...photos, photo]);
    } catch (err) {
      setKindError(kind, err instanceof ApiError ? err.message : "Upload failed. Try again.");
    } finally {
      setUploading(null);
      for (const el of [input.current, camera.current]) if (el) el.value = "";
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
                <div className="flex aspect-[4/3] flex-col overflow-hidden rounded-xl border border-dashed text-sm text-muted-foreground">
                  {uploading === kind ? (
                    <span className="flex flex-1 items-center justify-center">Uploading…</span>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => pick(kind, "camera")}
                        disabled={uploading !== null}
                        className="flex min-h-11 flex-1 items-center justify-center gap-2 transition-colors hover:bg-muted/60 hover:text-primary disabled:opacity-60"
                      >
                        <Camera className="size-5" strokeWidth={1.75} /> Take photo
                      </button>
                      <button
                        type="button"
                        onClick={() => pick(kind, "gallery")}
                        disabled={uploading !== null}
                        className="flex min-h-11 flex-1 items-center justify-center gap-2 border-t border-dashed transition-colors hover:bg-muted/60 hover:text-primary disabled:opacity-60"
                      >
                        <ImagePlus className="size-5" strokeWidth={1.75} /> Choose from gallery
                      </button>
                    </>
                  )}
                </div>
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
      {/* Opens the rear camera directly on phones; desktops fall back to a file picker. */}
      <input
        ref={camera}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file, uploadKind);
        }}
      />
    </div>
  );
}
