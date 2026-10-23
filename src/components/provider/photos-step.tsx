"use client";

import { ImagePlus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, ApiError, apiUpload } from "@/lib/api";
import { MAX_LISTING_PHOTOS, MAX_PHOTO_BYTES, PHOTO_TYPES } from "@/lib/constants";
import type { PhotoDto } from "@/server/listings/service";

type Props = { listingId: string; photos: PhotoDto[]; onChange: (photos: PhotoDto[]) => void };

export function PhotosStep({ listingId, photos, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<string | null>(null);

  async function upload(file: File) {
    if (!(PHOTO_TYPES as readonly string[]).includes(file.type)) {
      toast.error("Photos must be JPEG, PNG or WebP images.");
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      toast.error("That photo is over 2 MB. Pick a smaller one.");
      return;
    }
    setUploading(true);
    try {
      const form = new FormData();
      form.set("file", file);
      const photo = await apiUpload<PhotoDto>(`/api/provider/listings/${listingId}/photos`, form);
      onChange([...photos, photo]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Upload failed. Try again.");
    } finally {
      setUploading(false);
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

  const full = photos.length >= MAX_LISTING_PHOTOS;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Add up to {MAX_LISTING_PHOTOS} photos of the charger and the parking spot. JPEG, PNG or WebP, up to 2 MB each. ({photos.length}/{MAX_LISTING_PHOTOS})
      </p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {photos.map((p) => (
          <figure key={p.id} className="group relative aspect-[4/3] overflow-hidden rounded-xl border bg-muted">
            {/* eslint-disable-next-line @next/next/no-img-element -- Supabase public URL, no Next image optimizer */}
            <img src={p.url} alt={p.altText} className="size-full object-cover" />
            <Button
              variant="outline"
              size="icon"
              onClick={() => remove(p)}
              disabled={removing === p.id}
              aria-label="Remove photo"
              className="absolute top-2 right-2 size-10 bg-card/90 backdrop-blur"
            >
              <Trash2 strokeWidth={1.75} />
            </Button>
          </figure>
        ))}
        {!full && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={uploading}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-2 rounded-xl border border-dashed text-sm text-muted-foreground transition-colors hover:border-primary hover:text-primary disabled:opacity-60"
          >
            <ImagePlus className="size-6" strokeWidth={1.75} />
            {uploading ? "Uploading…" : "Add photo"}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
