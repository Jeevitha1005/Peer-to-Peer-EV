"use client";

import { ImageOff, Pencil, TriangleAlert, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { buttonVariants } from "@/components/ui/button";
import { api, toastApiError } from "@/lib/api";
import { CONNECTOR_LABEL, formatWatts, socketSummary } from "@/lib/constants";
import { formatINR } from "@/lib/money";
import { minuteToLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import type { ProviderListingDto } from "@/server/listings/service";

export function ListingCard({ listing }: { listing: ProviderListingDto }) {
  const [active, setActive] = useState(listing.isActive);
  const [pending, setPending] = useState(false);
  const cover = listing.photos[0];

  async function toggle() {
    const next = !active;
    setActive(next);
    setPending(true);
    try {
      await api(`/api/provider/listings/${listing.id}`, { method: "PATCH", body: { isActive: next } });
      toast.success(next ? "Listing is visible in search." : "Listing hidden from search.");
    } catch (err) {
      setActive(!next);
      toastApiError(err, "Couldn't update the listing. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <article className="flex flex-col overflow-hidden rounded-xl border bg-card card-hover">
      <div className="relative aspect-[16/9] bg-muted">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
          <img
            src={cover.url}
            alt={cover.altText || `Photo of ${listing.title}`}
            className="size-full object-cover"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = "/images/locations/green-leaf.svg";
            }}
          />
        ) : (
          <div className="grid size-full place-items-center text-subtle">
            <ImageOff className="size-6" strokeWidth={1.75} aria-label="No photo yet" />
          </div>
        )}
        <span
          className={cn(
            "absolute top-3 left-3 rounded-full px-2.5 py-1 text-xs font-semibold",
            active ? "bg-primary text-primary-foreground" : "bg-card/90 text-muted-foreground backdrop-blur",
          )}
        >
          {active && listing.completeness.complete ? "Live" : active ? "Needs details" : "Hidden"}
        </span>
      </div>
      {!listing.completeness.complete && (
        <Link
          href={`/provider/listings/${listing.id}/edit?step=${listing.completeness.firstMissingStep}`}
          className="flex min-h-11 items-start gap-2 border-b border-warning/40 bg-warning/15 px-5 py-3 text-sm hover:bg-warning/25"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" strokeWidth={1.75} />
          <span>
            <span className="font-semibold">Add address and photos to go live again</span>
            <span className="block text-xs text-muted-foreground">Missing: {listing.completeness.missing.join(", ")}. Hidden from search until then.</span>
          </span>
        </Link>
      )}
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-semibold">{listing.title}</h3>
            <p className="truncate text-sm text-muted-foreground">
              {listing.city} · {minuteToLabel(listing.openMinute)} – {minuteToLabel(listing.closeMinute)}
            </p>
          </div>
          <span className="shrink-0 font-semibold">{formatINR(listing.pricePerHourPaise)}/h</span>
        </div>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <Zap className="size-3.5" strokeWidth={1.75} />
          {[formatWatts(listing.powerWatts), socketSummary(listing), listing.connectorTypes.map((c) => CONNECTOR_LABEL[c]).join(", ")].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-auto flex items-center justify-between gap-3 pt-2">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
            {/* 44 px hit area around a 24 px track. */}
            <button
              type="button"
              role="switch"
              aria-checked={active}
              onClick={toggle}
              disabled={pending}
              className="-ml-0.5 flex h-11 w-12 shrink-0 items-center justify-center rounded-full disabled:opacity-60"
            >
              <span className={cn("relative h-6 w-11 rounded-full transition-colors duration-200", active ? "bg-primary" : "bg-muted-foreground/30")}>
                <span
                  className={cn(
                    "absolute top-0.5 left-0.5 size-5 rounded-full bg-card shadow transition-transform duration-200 ease-out",
                    active && "translate-x-5",
                  )}
                />
              </span>
            </button>
            Show in search
          </label>
          <Link href={`/provider/listings/${listing.id}/edit`} className={cn(buttonVariants({ variant: "outline" }), "h-11 px-3")}>
            <Pencil strokeWidth={1.75} /> Edit
          </Link>
        </div>
      </div>
    </article>
  );
}
