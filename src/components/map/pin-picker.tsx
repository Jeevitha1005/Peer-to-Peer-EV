"use client";

import { useEffect, useMemo, useRef } from "react";
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";
import { L, OSM_ATTRIBUTION, OSM_TILES } from "@/components/map/leaflet-setup";

type Props = {
  value: { lat: number; lng: number };
  onChange: (lat: number, lng: number) => void;
  className?: string;
};

function FollowValue({ value }: { value: { lat: number; lng: number } }) {
  const map = useMap();
  useEffect(() => {
    if (!map.getBounds().contains([value.lat, value.lng])) map.setView([value.lat, value.lng], Math.max(map.getZoom(), 16));
  }, [map, value.lat, value.lng]);
  return null;
}

function ClickToMove({ onChange }: { onChange: Props["onChange"] }) {
  useMapEvents({ click: (e) => onChange(e.latlng.lat, e.latlng.lng) });
  return null;
}

/** Draggable pin: drag it or tap the map to set the exact spot. */
export default function PinPicker({ value, onChange, className }: Props) {
  const markerRef = useRef<L.Marker | null>(null);
  const handlers = useMemo(
    () => ({
      dragend: () => {
        const pos = markerRef.current?.getLatLng();
        if (pos) onChange(pos.lat, pos.lng);
      },
    }),
    [onChange],
  );

  return (
    <div className={`isolate overflow-hidden ${className ?? ""}`}>
      <MapContainer center={[value.lat, value.lng]} zoom={16} scrollWheelZoom className="size-full">
        <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} />
        <FollowValue value={value} />
        <ClickToMove onChange={onChange} />
        <Marker position={[value.lat, value.lng]} draggable eventHandlers={handlers} ref={markerRef} />
      </MapContainer>
    </div>
  );
}
