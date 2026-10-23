"use client";

import { useEffect, useMemo } from "react";
import { Circle, MapContainer, Marker, TileLayer, useMap } from "react-leaflet";
import { cssVar, L, OSM_ATTRIBUTION, OSM_TILES } from "@/components/map/leaflet-setup";

export type MapPin = { id: string; lat: number; lng: number; label: string };

type Props = {
  center: [number, number];
  zoom?: number;
  pins?: MapPin[];
  activePinId?: string | null;
  you?: [number, number] | null;
  circle?: { center: [number, number]; radiusM: number } | null;
  onPinClick?: (id: string) => void;
  className?: string;
};

function Recenter({ lat, lng, zoom }: { lat: number; lng: number; zoom: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], zoom, { animate: true });
  }, [map, lat, lng, zoom]);
  return null;
}

const youIcon = L.divIcon({ className: "", html: '<span class="you-pin" aria-label="You are here"></span>', iconSize: [18, 18], iconAnchor: [9, 9] });

function pinIcon(label: string, index: number, active: boolean) {
  return L.divIcon({
    className: "",
    html: `<span class="price-pin${active ? " is-active" : ""}" style="animation-delay:${Math.min(index, 12) * 60}ms">${label}</span>`,
    iconSize: [72, 30],
    iconAnchor: [36, 30],
  });
}

export default function MapView({ center, zoom = 14, pins = [], activePinId, you, circle, onPinClick, className }: Props) {
  const icons = useMemo(() => pins.map((p, i) => pinIcon(p.label, i, p.id === activePinId)), [pins, activePinId]);
  const circleColor = useMemo(() => (circle ? cssVar("--primary") : ""), [circle]);

  return (
    <div className={`isolate overflow-hidden ${className ?? ""}`}>
      <MapContainer center={center} zoom={zoom} scrollWheelZoom={false} className="size-full">
        <TileLayer url={OSM_TILES} attribution={OSM_ATTRIBUTION} />
        <Recenter lat={center[0]} lng={center[1]} zoom={zoom} />
        {circle && (
          <Circle center={circle.center} radius={circle.radiusM} pathOptions={{ color: circleColor, fillColor: circleColor, fillOpacity: 0.15, weight: 1.5 }} />
        )}
        {you && <Marker position={you} icon={youIcon} keyboard={false} />}
        {pins.map((p, i) => (
          <Marker
            key={p.id}
            position={[p.lat, p.lng]}
            icon={icons[i]}
            title={p.label}
            eventHandlers={onPinClick ? { click: () => onPinClick(p.id) } : undefined}
          />
        ))}
      </MapContainer>
    </div>
  );
}
