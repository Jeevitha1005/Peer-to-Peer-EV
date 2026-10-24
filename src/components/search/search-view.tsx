"use client";

import { Crosshair, ImageOff, MapPin, Search, SlidersHorizontal, Zap } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { MapView, type MapPin as Pin } from "@/components/map";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api, ApiError } from "@/lib/api";
import { CONNECTOR_LABEL, CONNECTOR_TYPES, SEARCH_RADII_KM, type ConnectorName } from "@/lib/constants";
import { formatINRShort } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { GeoResult } from "@/server/geo/nominatim";
import type { NearbyListingDto } from "@/server/listings/search";

type Props = { defaultCenter: { lat: number; lng: number } };
type Status = "loading" | "ready" | "error";

const chipClass = (selected: boolean) =>
  cn(
    "h-11 rounded-full border px-4 text-sm font-medium transition-colors duration-150 active:scale-[0.97]",
    selected ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
  );

function distanceLabel(km: number) {
  return km < 0.5 ? "Under 0.5 km" : `${km} km away`;
}

export function SearchView({ defaultCenter }: Props) {
  const [center, setCenter] = useState(defaultCenter);
  const [placeLabel, setPlaceLabel] = useState("the city centre");
  const [you, setYou] = useState<[number, number] | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [connector, setConnector] = useState<ConnectorName | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);

  // Each response is tagged with the query it answers; "loading" = the latest answer is for an older query.
  const requestKey = `${center.lat},${center.lng},${radiusKm},${connector ?? ""},${reloadKey}`;
  const [answer, setAnswer] = useState<{ key: string; ok: boolean; items: NearbyListingDto[] } | null>(null);
  const status: Status = !answer || answer.key !== requestKey ? "loading" : answer.ok ? "ready" : "error";
  const results = useMemo(() => (answer?.ok ? answer.items : []), [answer]);

  useEffect(() => {
    const ctrl = new AbortController();
    const q = new URLSearchParams({ lat: String(center.lat), lng: String(center.lng), radiusKm: String(radiusKm) });
    if (connector) q.set("connector", connector);
    fetch(`/api/listings/nearby?${q}`, { signal: ctrl.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(String(res.status));
        setAnswer({ key: requestKey, ok: true, items: (await res.json()) as NearbyListingDto[] });
      })
      .catch((err: unknown) => {
        if (!ctrl.signal.aborted) {
          console.warn("search failed", err);
          setAnswer({ key: requestKey, ok: false, items: [] });
        }
      });
    return () => ctrl.abort();
  }, [center, radiusKm, connector, requestKey]);

  const locateMe = useCallback(() => {
    if (!window.isSecureContext || !("geolocation" in navigator)) {
      toast.error("Location needs a secure page. On a phone, open the https tunnel link.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setCenter({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setYou([pos.coords.latitude, pos.coords.longitude]);
        setPlaceLabel("you");
      },
      () => {
        setLocating(false);
        toast.error("We couldn't get your location. Allow location access, or search for a place instead.");
      },
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  }, []);

  async function searchPlace(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length < 3) {
      toast.error("Type at least 3 characters to search.");
      return;
    }
    setSearching(true);
    try {
      const found = await api<GeoResult[]>(`/api/geo/search?${new URLSearchParams({ q: query.trim() })}`);
      const first = found[0];
      if (!first) {
        toast.error("No places found. Try an area or landmark name.");
        return;
      }
      setCenter({ lat: first.lat, lng: first.lng });
      setYou(null);
      setPlaceLabel(first.label.split(",").slice(0, 2).join(","));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Search failed. Try again.");
    } finally {
      setSearching(false);
    }
  }

  const pins: Pin[] = useMemo(
    () => results.map((r) => ({ id: r.id, lat: r.approxLat, lng: r.approxLng, label: formatINRShort(r.pricePerHourPaise) })),
    [results],
  );

  const focusCard = useCallback((id: string) => {
    setActiveId(id);
    document.getElementById(`listing-${id}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  const nextRadius = SEARCH_RADII_KM.find((r) => r > radiusKm);
  const filterCount = (radiusKm !== 5 ? 1 : 0) + (connector ? 1 : 0);

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 sm:flex-row">
        <form onSubmit={searchPlace} className="flex flex-1 gap-2" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" strokeWidth={1.75} />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search an area or landmark" aria-label="Search a place" className="h-11 pl-9" />
          </div>
          <Button type="submit" variant="outline" className="h-11 px-4" disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </Button>
        </form>
        <div className="flex gap-2">
          <Button variant="outline" className="h-11 flex-1 px-4 sm:flex-none" onClick={locateMe} disabled={locating}>
            <Crosshair strokeWidth={1.75} /> {locating ? "Locating…" : "Use my location"}
          </Button>
          <Sheet>
            <SheetTrigger className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              <SlidersHorizontal strokeWidth={1.75} /> Filters{filterCount > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{filterCount}</span>}
            </SheetTrigger>
            <SheetContent side="right" className="p-6">
              <SheetHeader className="p-0">
                <SheetTitle>Filters</SheetTitle>
                <SheetDescription>Results update as you change these.</SheetDescription>
              </SheetHeader>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Distance</legend>
                <div className="flex flex-wrap gap-2">
                  {SEARCH_RADII_KM.map((r) => (
                    <button key={r} type="button" aria-pressed={radiusKm === r} onClick={() => setRadiusKm(r)} className={chipClass(radiusKm === r)}>
                      {r} km
                    </button>
                  ))}
                </div>
              </fieldset>
              <fieldset className="space-y-3">
                <legend className="text-sm font-medium">Connector</legend>
                <div className="flex flex-wrap gap-2">
                  <button type="button" aria-pressed={connector === null} onClick={() => setConnector(null)} className={chipClass(connector === null)}>
                    Any
                  </button>
                  {CONNECTOR_TYPES.map((c) => (
                    <button key={c} type="button" aria-pressed={connector === c} onClick={() => setConnector(c)} className={chipClass(connector === c)}>
                      {CONNECTOR_LABEL[c]}
                    </button>
                  ))}
                </div>
              </fieldset>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.15fr]">
        <section className="order-2 lg:order-1" aria-live="polite">
          <p className="mb-3 text-sm text-muted-foreground">
            {status === "loading"
              ? "Finding chargers near you…"
              : status === "ready"
                ? `${results.length} ${results.length === 1 ? "charger" : "chargers"} within ${radiusKm} km of ${placeLabel}`
                : " "}
          </p>

          {status === "loading" && (
            <ul className="space-y-3" aria-busy="true">
              {Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="flex gap-4 rounded-xl border bg-card p-3">
                  <div className="size-24 shrink-0 animate-pulse rounded-lg bg-muted" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 w-2/3 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-1/3 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
                  </div>
                </li>
              ))}
            </ul>
          )}

          {status === "error" && (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <p className="font-medium">We couldn&apos;t load chargers.</p>
              <p className="mt-1 text-sm text-muted-foreground">Check your connection and try again.</p>
              <Button variant="outline" className="mt-4 h-11 px-4" onClick={() => setReloadKey((k) => k + 1)}>
                Try again
              </Button>
            </div>
          )}

          {status === "ready" && results.length === 0 && (
            <div className="rounded-xl border border-dashed p-8 text-center">
              <MapPin className="mx-auto size-8 text-subtle" strokeWidth={1.75} />
              <p className="mt-3 font-medium">No chargers within {radiusKm} km.</p>
              <p className="mt-1 text-sm text-muted-foreground">Try a wider area{connector ? " or any connector" : ""}.</p>
              <div className="mt-4 flex justify-center gap-2">
                {nextRadius && (
                  <Button variant="outline" className="h-11 px-4" onClick={() => setRadiusKm(nextRadius)}>
                    Search within {nextRadius} km
                  </Button>
                )}
                {connector && (
                  <Button variant="ghost" className="h-11 px-4" onClick={() => setConnector(null)}>
                    Any connector
                  </Button>
                )}
              </div>
            </div>
          )}

          {status === "ready" && results.length > 0 && (
            <ul className="space-y-3">
              {results.map((r) => (
                <li key={r.id} id={`listing-${r.id}`}>
                  <Link
                    href={`/listings/${r.id}`}
                    onMouseEnter={() => setActiveId(r.id)}
                    onFocus={() => setActiveId(r.id)}
                    className={cn(
                      "flex gap-4 rounded-xl border bg-card p-3 transition duration-200 ease-out hover:-translate-y-1 hover:scale-[1.02] hover:shadow-lg hover:shadow-foreground/5",
                      activeId === r.id && "border-primary",
                    )}
                  >
                    <div className="size-24 shrink-0 overflow-hidden rounded-lg bg-muted">
                      {r.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
                        <img src={r.photoUrl} alt={`Photo of ${r.title}`} className="size-full object-cover" />
                      ) : (
                        <div className="grid size-full place-items-center text-subtle">
                          <ImageOff className="size-5" strokeWidth={1.75} aria-label="No photo" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1 py-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="truncate font-heading text-base font-semibold">{r.title}</h2>
                        <span className="shrink-0 font-semibold">{formatINRShort(r.pricePerHourPaise)}/h</span>
                      </div>
                      <p className="mt-0.5 text-sm text-muted-foreground">{distanceLabel(r.distanceKm)}</p>
                      <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        <Zap className="size-3.5" strokeWidth={1.75} />
                        {r.powerWatts / 1000} kW · {r.connectorTypes.map((c) => CONNECTOR_LABEL[c as ConnectorName] ?? c).join(", ")}
                      </p>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="order-1 h-64 overflow-hidden rounded-xl border sm:h-80 lg:sticky lg:top-20 lg:order-2 lg:h-[calc(100dvh-7rem)]">
          <MapView
            center={[center.lat, center.lng]}
            zoom={radiusKm >= 10 ? 12 : 14}
            pins={pins}
            activePinId={activeId}
            you={you}
            onPinClick={focusCard}
            className="size-full"
          />
        </div>
      </div>
    </div>
  );
}
