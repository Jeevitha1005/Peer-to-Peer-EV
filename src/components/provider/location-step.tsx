"use client";

import { MapPin, Search } from "lucide-react";
import { useCallback, useRef, useState, type FormEvent } from "react";
import { PinPicker } from "@/components/map";
import type { ListingDraft } from "@/components/provider/listing-wizard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import type { GeoResult } from "@/server/geo/nominatim";

type Props = { draft: ListingDraft; update: (patch: Partial<ListingDraft>) => void };

function addressPatch(r: GeoResult): Partial<ListingDraft> {
  const patch: Partial<ListingDraft> = {};
  if (r.address.addressLine) patch.addressLine = r.address.addressLine;
  if (r.address.city) patch.city = r.address.city;
  if (r.address.pincode) patch.pincode = r.address.pincode;
  return patch;
}

export function LocationStep({ draft, update }: Props) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoResult[] | null>(null);
  const [searching, setSearching] = useState(false);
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
          setHint("Address filled in from the pin. Please check it.");
        }
      } catch {
        // Reverse geocoding is a convenience; the provider can type the address.
      }
    },
    [update],
  );

  function choose(r: GeoResult) {
    update({ lat: r.lat, lng: r.lng, ...addressPatch(r) });
    setResults(null);
    setHint("Pin moved. Drag it to the exact charging spot.");
  }

  return (
    <div className="space-y-5">
      <form onSubmit={search} className="flex gap-2" role="search">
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
          {hint ?? "Drag the pin or tap the map to mark the exact spot. Drivers see only the rough area until their booking is confirmed."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="addressLine">Street address</Label>
          <Input id="addressLine" value={draft.addressLine} onChange={(e) => update({ addressLine: e.target.value })} className="h-11" />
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
          <p className="text-xs text-muted-foreground">Shown to the driver only after their booking is confirmed.</p>
        </div>
      </div>
    </div>
  );
}
