"use client";

import { Crosshair, MapPin, Search } from "lucide-react";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { PinPicker } from "@/components/map";
import type { ListingDraft } from "@/components/provider/listing-wizard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { locate } from "@/lib/location";
import type { GeoResult } from "@/server/geo/nominatim";

type Props = { draft: ListingDraft; update: (patch: Partial<ListingDraft>) => void };

function addressPatch(r: GeoResult): Partial<ListingDraft> {
  const patch: Partial<ListingDraft> = {};
  if (r.address.buildingName) patch.buildingName = r.address.buildingName;
  if (r.address.addressLine) patch.addressLine = r.address.addressLine;
  if (r.address.city) patch.city = r.address.city;
  if (r.address.state) patch.state = r.address.state;
  if (r.address.pincode) patch.pincode = r.address.pincode;
  return patch;
}

/** A latitude/longitude box that keeps the provider's typing (e.g. "12.") while staying in sync with the pin. */
function CoordInput(props: { id: string; label: string; value: number; min: number; max: number; onCommit: (v: number) => void }) {
  const { value, onCommit } = props;
  const [text, setText] = useState(value.toFixed(6));
  // When the pin moves, show the new value (adjusting state during render, not in an effect).
  const [shown, setShown] = useState(value);
  if (shown !== value) {
    setShown(value);
    if (Number(text) !== value) setText(value.toFixed(6));
  }
  return (
    <div className="space-y-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      <Input
        id={props.id}
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          const t = e.target.value.replace(/[^\d.-]/g, "");
          setText(t);
          const n = Number(t);
          if (t !== "" && Number.isFinite(n) && n >= props.min && n <= props.max) onCommit(n);
        }}
        className="h-11 font-mono"
      />
    </div>
  );
}

export function LocationStep({ draft, update }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [locating, setLocating] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const reverseSeq = useRef(0);

  async function search(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length < 3) {
      setHint("Type at least 3 characters to search.");
      return;
    }
    setSearching(true);
    setHint(null);
    try {
      const found = await api<GeoResult[]>(`/api/geo/search?${new URLSearchParams({ q: query.trim() })}`);
      setResults(found);
      if (found.length === 0) setHint("No places found. Try a nearby landmark or area name.");
    } catch (err) {
      setHint(err instanceof ApiError ? err.message : "Search failed. Try again.");
    } finally {
      setSearching(false);
    }
  }

  const movePin = useCallback(
    async (lat: number, lng: number) => {
      update({ lat, lng });
      const seq = ++reverseSeq.current;
      try {
        const r = await api<GeoResult | null>(`/api/geo/reverse?${new URLSearchParams({ lat: String(lat), lng: String(lng) })}`);
        if (r && seq === reverseSeq.current) {
          update(addressPatch(r));
          setHint("Address filled in from the pin. Please check every field.");
        }
      } catch {
        // Reverse geocoding is a convenience; the provider can type the address.
      }
    },
    [update],
  );

  async function useCurrentLocation() {
    setLocating(true);
    const result = await locate();
    setLocating(false);
    if (!result.ok) {
      setHint(result.message);
      return;
    }
    await movePin(result.lat, result.lng);
    setHint(`Pin set from your phone's GPS (accurate to about ${Math.round(result.accuracyM)} m). Drag it if it's off.`);
  }

  function choose(r: GeoResult) {
    update({ lat: r.lat, lng: r.lng, ...addressPatch(r) });
    setResults(null);
    setHint("Pin moved. Drag it to the exact charging spot.");
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row">
        <form onSubmit={search} className="flex flex-1 gap-2" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" strokeWidth={1.75} />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search an address or area"
              aria-label="Search address"
              className="h-11 pl-9"
            />
          </div>
          <Button type="submit" variant="outline" className="h-11 px-4" disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </Button>
        </form>
        <Button type="button" variant="outline" className="h-11 px-4" onClick={useCurrentLocation} disabled={locating}>
          <Crosshair strokeWidth={1.75} /> {locating ? "Locating…" : "I'm at the charger"}
        </Button>
      </div>

      {results && results.length > 0 && (
        <ul className="divide-y overflow-hidden rounded-lg border bg-card">
          {results.map((r) => (
            <li key={`${r.lat},${r.lng}`}>
              <button type="button" onClick={() => choose(r)} className="flex w-full items-start gap-2 px-3 py-3 text-left text-sm hover:bg-muted">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.75} />
                <span className="line-clamp-2">{r.label}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div>
        <PinPicker value={{ lat: draft.lat, lng: draft.lng }} onChange={movePin} className="h-72 rounded-xl border sm:h-80" />
        <p className="mt-2 text-xs text-muted-foreground">
          {hint ?? "Drag the pin or tap the map to mark the exact charging spot. Drivers see only the rough area until their booking is confirmed."}
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <CoordInput id="lat" label="Latitude" value={draft.lat} min={-90} max={90} onCommit={(lat) => update({ lat })} />
        <CoordInput id="lng" label="Longitude" value={draft.lng} min={-180} max={180} onCommit={(lng) => update({ lng })} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="buildingName">Building name / house number</Label>
          <Input
            id="buildingName"
            value={draft.buildingName}
            onChange={(e) => update({ buildingName: e.target.value })}
            placeholder="No. 42, Green Villa Apartments, Block B"
            className="h-11"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="addressLine">Street and area</Label>
          <Input id="addressLine" value={draft.addressLine} onChange={(e) => update({ addressLine: e.target.value })} placeholder="5th Cross Road, Indiranagar" className="h-11" />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="landmark">Landmark (optional)</Label>
          <Input id="landmark" value={draft.landmark} onChange={(e) => update({ landmark: e.target.value })} placeholder="Opposite the park gate" className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="city">City</Label>
          <Input id="city" value={draft.city} onChange={(e) => update({ city: e.target.value })} className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="state">State</Label>
          <Input id="state" value={draft.state} onChange={(e) => update({ state: e.target.value })} placeholder="Karnataka" className="h-11" />
        </div>
        <div className="space-y-2">
          <Label htmlFor="pincode">Pincode</Label>
          <Input id="pincode" inputMode="numeric" maxLength={6} value={draft.pincode} onChange={(e) => update({ pincode: e.target.value.replace(/\D/g, "") })} className="h-11" />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="accessInstructions">Access instructions</Label>
          <Textarea
            id="accessInstructions"
            rows={3}
            value={draft.accessInstructions}
            onChange={(e) => update({ accessInstructions: e.target.value })}
            placeholder="Ring the bell at the gate. The charger is on the left wall of the garage."
          />
          <p className="text-xs text-muted-foreground">The full address, exact coordinates and these instructions are shown to the driver after payment is verified.</p>
        </div>
      </div>
    </div>
  );
}
