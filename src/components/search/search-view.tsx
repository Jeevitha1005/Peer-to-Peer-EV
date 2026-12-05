"use client";

import { Bike, Car, Crosshair, ImageOff, LocateFixed, MapPin, Plane, Search, SlidersHorizontal, Star, Zap } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { MapView, type MapPin as Pin } from "@/components/map";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { api, toastApiError } from "@/lib/api";
import {
  CONNECTOR_LABEL,
  CONNECTOR_TYPES,
  formatWatts,
  isVehicleType,
  SEARCH_RADII_KM,
  VEHICLE_LABEL,
  type ConnectorName,
  type VehicleType,
} from "@/lib/constants";
import { locate, watchLocation } from "@/lib/location";
import { formatINRShort } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { GeoResult } from "@/server/geo/nominatim";
import type { CityDto, NearbyListingDto } from "@/server/listings/search";

type Props = { defaultCenter: { lat: number; lng: number } };
type Status = "loading" | "ready" | "error";

const VEHICLE_ICON = { SCOOTER: Bike, CAR: Car } as const;

const chipClass = (selected: boolean) =>
  cn(
    "h-11 rounded-full border px-4 text-sm font-medium transition-colors duration-150 active:scale-[0.97]",
    selected ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
  );

function distanceLabel(km: number) {
  return km < 0.5 ? "Under 0.5 km" : `${km} km away`;
}

function socketsLabel(vehicle: VehicleType, n: number) {
  return vehicle === "CAR" ? `${n} car ${n === 1 ? "socket" : "sockets"}` : `${n} scooter ${n === 1 ? "point" : "points"}`;
}

/** Big, explicit choice: the results depend on it, so we never guess. */
function VehicleChooser({ value, onChange, compact }: { value: VehicleType | null; onChange: (v: VehicleType) => void; compact?: boolean }) {
  return (
    <div role="radiogroup" aria-label="What are you charging?" className={cn("grid grid-cols-2 gap-2", compact ? "sm:w-72" : "gap-3")}>
      {(["SCOOTER", "CAR"] as const).map((v) => {
        const Icon = VEHICLE_ICON[v];
        const selected = value === v;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(v)}
            className={cn(
              "flex items-center justify-center gap-2 rounded-xl border font-medium transition-colors duration-150 active:scale-[0.97]",
              compact ? "h-11 text-sm" : "h-24 flex-col text-base",
              selected ? "border-primary bg-accent text-accent-foreground" : "bg-card text-muted-foreground hover:border-primary hover:text-foreground",
            )}
          >
            <Icon className={compact ? "size-4" : "size-7"} strokeWidth={1.75} />
            {VEHICLE_LABEL[v]}
          </button>
        );
      })}
    </div>
  );
}

export function SearchView({ defaultCenter }: Props) {
  const searchParams = useSearchParams();
  const fromUrl = searchParams.get("vehicle");
  const [vehicle, setVehicle] = useState<VehicleType | null>(isVehicleType(fromUrl) ? fromUrl : null);
  const [center, setCenter] = useState(defaultCenter);
  const [placeLabel, setPlaceLabel] = useState("the city centre");
  const [you, setYou] = useState<[number, number] | null>(null);
  const [following, setFollowing] = useState(false);
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [connector, setConnector] = useState<ConnectorName | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [cities, setCities] = useState<CityDto[]>([]);
  const stopWatch = useRef<(() => void) | null>(null);

  function chooseVehicle(v: VehicleType) {
    setVehicle(v);
    if (v === "SCOOTER") setConnector(null);
    // Keep the choice in the URL so Back and shared links remember it (Next keeps useSearchParams in sync).
    const url = new URL(window.location.href);
    url.searchParams.set("vehicle", v);
    window.history.replaceState(null, "", url);
  }

  // Each response is tagged with the query it answers; "loading" = the latest answer is for an older query.
  const requestKey = `${vehicle},${center.lat},${center.lng},${radiusKm},${connector ?? ""},${reloadKey}`;
  const [answer, setAnswer] = useState<{ key: string; ok: boolean; items: NearbyListingDto[] } | null>(null);
  const status: Status = !answer || answer.key !== requestKey ? "loading" : answer.ok ? "ready" : "error";
  const results = useMemo(() => (answer?.ok ? answer.items : []), [answer]);

  useEffect(() => {
    if (!vehicle) return;
    const ctrl = new AbortController();
    const q = new URLSearchParams({ lat: String(center.lat), lng: String(center.lng), radiusKm: String(radiusKm), vehicle });
    if (connector) q.set("connector", connector);
    // Same helper as everywhere else: 15 s timeout and one automatic retry; aborted when the query changes.
    api<NearbyListingDto[]>(`/api/listings/nearby?${q}`, { signal: ctrl.signal })
      .then((items) => setAnswer({ key: requestKey, ok: true, items }))
      .catch((err: unknown) => {
        if (!ctrl.signal.aborted) {
          console.warn("search failed", err);
          setAnswer({ key: requestKey, ok: false, items: [] });
        }
      });
    return () => ctrl.abort();
  }, [vehicle, center, radiusKm, connector, requestKey]);

  useEffect(() => {
    if (!vehicle) return;
    api<CityDto[]>(`/api/listings/cities?${new URLSearchParams({ vehicle })}`).then(setCities, () => setCities([]));
  }, [vehicle]);

  // Stop the GPS watch when leaving the page.
  useEffect(() => () => stopWatch.current?.(), []);

  const locateMe = useCallback(async () => {
    setLocating(true);
    const fix = await locate();
    setLocating(false);
    if (!fix.ok) {
      toast.error(fix.message);
      return;
    }
    setCenter({ lat: fix.lat, lng: fix.lng });
    setYou([fix.lat, fix.lng]);
    setPlaceLabel("you");
    // Keep the blue "you" dot live as the driver moves; results only reload when they tap again.
    stopWatch.current?.();
    stopWatch.current = watchLocation(
      (f) => setYou([f.lat, f.lng]),
      (message) => {
        stopWatch.current?.();
        stopWatch.current = null;
        setFollowing(false);
        toast.error(message);
      },
    );
    setFollowing(true);
  }, []);

  function goTo(lat: number, lng: number, label: string, radius?: number) {
    stopWatch.current?.();
    stopWatch.current = null;
    setFollowing(false);
    setYou(null);
    setCenter({ lat, lng });
    setPlaceLabel(label);
    if (radius) setRadiusKm(radius);
  }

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
        toast.error("No places found. Try a city, area or landmark name.");
        return;
      }
      goTo(first.lat, first.lng, first.label.split(",").slice(0, 2).join(","), Math.max(radiusKm, 10));
    } catch (err) {
      toastApiError(err, "Search failed. Try again.");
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
  const otherCities = cities.filter((c) => c.city.toLowerCase() !== placeLabel.trim().toLowerCase());

  if (!vehicle) {
    return (
      <div className="mx-auto w-full max-w-md flex-1 px-4 py-12 sm:py-16">
        <p className="text-sm font-medium text-primary">Step 1</p>
        <h2 className="mt-1 text-2xl font-semibold">What are you charging?</h2>
        <p className="mt-1.5 text-sm text-muted-foreground">We only show chargers that have a free socket for your vehicle.</p>
        <div className="mt-6">
          <VehicleChooser value={null} onChange={chooseVehicle} />
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <VehicleChooser value={vehicle} onChange={chooseVehicle} compact />
        <form onSubmit={searchPlace} className="flex flex-1 gap-2" role="search">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" strokeWidth={1.75} />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search any city, area or landmark"
              aria-label="Search a place"
              className="h-11 pl-9"
            />
          </div>
          <Button type="submit" variant="outline" className="h-11 px-4" disabled={searching}>
            {searching ? "Searching…" : "Search"}
          </Button>
        </form>
        <div className="flex gap-2">
          <Button variant="outline" className={cn("h-11 flex-1 px-4 sm:flex-none", following && "border-primary text-primary")} onClick={locateMe} disabled={locating}>
            {following ? <LocateFixed strokeWidth={1.75} /> : <Crosshair strokeWidth={1.75} />} {locating ? "Locating…" : following ? "Live location" : "Use my location"}
          </Button>
          <Sheet>
            <SheetTrigger className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
              <SlidersHorizontal strokeWidth={1.75} /> Filters{filterCount > 0 && <span className="rounded-full bg-primary px-1.5 text-xs text-primary-foreground">{filterCount}</span>}
            </SheetTrigger>
            <SheetContent side="right" className="p-6">
              <SheetHeader className="p-0 pr-12">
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
              {vehicle === "CAR" && (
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
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {otherCities.length > 0 && (
        <div className="no-scrollbar -mx-4 mt-3 flex items-center gap-2 overflow-x-auto px-4 pb-1">
          <span className="flex shrink-0 items-center gap-1.5 text-sm text-muted-foreground">
            <Plane className="size-4" strokeWidth={1.75} /> Travelling? {VEHICLE_LABEL[vehicle]} chargers in:
          </span>
          {otherCities.map((c) => (
            <button key={c.city} type="button" onClick={() => goTo(c.lat, c.lng, c.city, 25)} className={cn(chipClass(false), "shrink-0")}>
              {c.city} <span className="text-subtle">{c.listings}</span>
            </button>
          ))}
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <section className="order-2 lg:order-1" aria-live="polite">
          <p className="mb-3 text-sm text-muted-foreground">
            {status === "loading"
              ? `Finding ${VEHICLE_LABEL[vehicle].toLowerCase()} chargers near ${placeLabel}…`
              : status === "ready"
                ? `${results.length} ${VEHICLE_LABEL[vehicle].toLowerCase()} ${results.length === 1 ? "charger" : "chargers"} within ${radiusKm} km of ${placeLabel}`
                : " "}
          </p>

          {status === "loading" && (
            <ul className="space-y-3" aria-busy="true">
              {Array.from({ length: 4 }, (_, i) => (
                <li key={i} className="flex gap-4 rounded-xl border bg-card p-3">
                  <div className="size-24 shrink-0 animate-shimmer rounded-lg bg-muted" />
                  <div className="flex-1 space-y-2 py-1">
                    <div className="h-4 w-2/3 animate-shimmer rounded bg-muted" />
                    <div className="h-3 w-1/3 animate-shimmer rounded bg-muted" />
                    <div className="h-3 w-1/2 animate-shimmer rounded bg-muted" />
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
              <p className="mt-3 font-medium">
                No {VEHICLE_LABEL[vehicle].toLowerCase()} chargers within {radiusKm} km.
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a wider area{connector ? " or any connector" : ""}, or search the city you&apos;re travelling to.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2">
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
                    href={`/listings/${r.id}?${new URLSearchParams({ vehicle })}`}
                    onMouseEnter={() => setActiveId(r.id)}
                    onFocus={() => setActiveId(r.id)}
                    className={cn("flex gap-4 rounded-xl border bg-card p-3 card-hover", activeId === r.id && "border-primary")}
                  >
                    <div className="size-24 shrink-0 overflow-hidden rounded-lg border bg-muted">
                      {r.photoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
                        <img
                          src={r.photoUrl}
                          alt={`Photo of ${r.title}`}
                          className="size-full object-cover"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = "/images/locations/green-leaf.svg";
                          }}
                        />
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
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
                        <span>
                          {r.city} · {distanceLabel(r.distanceKm)}
                        </span>
                        {r.ratingAvg !== null && (
                          <span className="flex items-center gap-0.5 text-foreground">
                            <Star className="size-3.5 fill-warning text-warning" strokeWidth={1.75} aria-hidden /> {r.ratingAvg.toFixed(1)}
                            <span className="text-muted-foreground">({r.ratingCount})</span>
                          </span>
                        )}
                      </p>
                      <p className="mt-2 flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
                        <Zap className="size-3.5" strokeWidth={1.75} />
                        {[
                          socketsLabel(vehicle, r.sockets),
                          formatWatts(r.powerWatts),
                          vehicle === "CAR" ? r.connectorTypes.map((c) => CONNECTOR_LABEL[c as ConnectorName] ?? c).join(", ") : "",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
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
            zoom={radiusKm >= 25 ? 11 : radiusKm >= 10 ? 12 : 14}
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
