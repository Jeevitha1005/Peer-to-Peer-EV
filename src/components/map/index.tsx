"use client";

import dynamic from "next/dynamic";

// Leaflet touches `window`, so both maps load only in the browser.
function MapSkeleton() {
  return <div className="size-full animate-shimmer bg-muted" aria-label="Loading map" />;
}

export const MapView = dynamic(() => import("@/components/map/map-view"), { ssr: false, loading: MapSkeleton });
export const PinPicker = dynamic(() => import("@/components/map/pin-picker"), { ssr: false, loading: MapSkeleton });

export type { MapPin } from "@/components/map/map-view";
