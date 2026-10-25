"use client";

import { ArrowLeft, ArrowRight, Minus, Pencil, Plus } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { LocationStep } from "@/components/provider/location-step";
import { PhotosStep } from "@/components/provider/photos-step";
import { StepIndicator } from "@/components/provider/step-indicator";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import {
  CONNECTOR_LABEL,
  CONNECTOR_TYPES,
  formatWatts,
  MAX_PRICE_PAISE,
  MAX_SOCKETS,
  MIN_PRICE_PAISE,
  PHOTO_KIND_LABEL,
  PHOTO_KINDS,
  WEEKDAYS,
  type ConnectorName,
} from "@/lib/constants";
import { formatAddress, formatCoords } from "@/lib/geo";
import { formatINR } from "@/lib/money";
import { listingDetailsSchema, listingHoursSchema, listingLocationSchema } from "@/lib/schemas";
import { minuteToLabel } from "@/lib/time";
import { cn } from "@/lib/utils";
import { computeAmountPaise } from "@/server/bookings/pricing";
import type { PhotoDto, ProviderListingDto } from "@/server/listings/service";

const STEPS = ["Details", "Location", "Hours & price", "Photos", "Review"] as const;

export type ListingDraft = {
  title: string;
  description: string;
  carSockets: number;
  scooterPoints: number;
  connectorTypes: ConnectorName[];
  powerWatts: string;
  lat: number;
  lng: number;
  buildingName: string;
  addressLine: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  accessInstructions: string;
  openMinute: number;
  closeMinute: number;
  openDays: number[];
  priceRupees: string;
};

type Props = {
  listing?: ProviderListingDto;
  /** Open on this step (the dashboard's "Add address and photos" banner links to the first missing one). */
  initialStep?: number;
  defaultCenter: { lat: number; lng: number };
  defaultCity: string;
};

const FIELD_STEP: Record<string, number> = {
  title: 0,
  description: 0,
  carSockets: 0,
  scooterPoints: 0,
  connectorTypes: 0,
  powerWatts: 0,
  location: 1,
  lat: 1,
  lng: 1,
  buildingName: 1,
  addressLine: 1,
  landmark: 1,
  city: 1,
  state: 1,
  pincode: 1,
  accessInstructions: 1,
  openMinute: 2,
  closeMinute: 2,
  openDays: 2,
  pricePerHourPaise: 2,
  photos: 3,
};

function toDraft(l: ProviderListingDto | undefined, center: Props["defaultCenter"], city: string): ListingDraft {
  if (!l) {
    return {
      title: "",
      description: "",
      carSockets: 1,
      scooterPoints: 0,
      connectorTypes: [],
      powerWatts: "7400",
      lat: center.lat,
      lng: center.lng,
      buildingName: "",
      addressLine: "",
      landmark: "",
      city,
      state: "",
      pincode: "",
      accessInstructions: "",
      openMinute: 8 * 60,
      closeMinute: 20 * 60,
      openDays: [1, 2, 3, 4, 5, 6, 7],
      priceRupees: "5",
    };
  }
  return {
    title: l.title,
    description: l.description,
    carSockets: l.carSockets,
    scooterPoints: l.scooterPoints,
    connectorTypes: l.connectorTypes,
    powerWatts: String(l.powerWatts),
    lat: l.lat,
    lng: l.lng,
    buildingName: l.buildingName,
    addressLine: l.addressLine,
    landmark: l.landmark ?? "",
    city: l.city,
    state: l.state,
    pincode: l.pincode,
    accessInstructions: l.accessInstructions,
    openMinute: l.openMinute,
    closeMinute: l.closeMinute,
    openDays: l.openDays,
    priceRupees: String(l.pricePerHourPaise / 100),
  };
}

const toNumber = (s: string) => (s.trim() === "" ? Number.NaN : Number(s));

function toPayload(d: ListingDraft) {
  return {
    title: d.title,
    description: d.description,
    carSockets: d.carSockets,
    scooterPoints: d.scooterPoints,
    // Connectors describe car sockets; a scooter-only spot has none.
    connectorTypes: d.carSockets > 0 ? d.connectorTypes : [],
    powerWatts: toNumber(d.powerWatts),
    lat: d.lat,
    lng: d.lng,
    buildingName: d.buildingName,
    addressLine: d.addressLine,
    // Send "" (not undefined) so clearing the landmark while editing really clears it.
    landmark: d.landmark,
    city: d.city,
    state: d.state,
    pincode: d.pincode,
    accessInstructions: d.accessInstructions,
    openMinute: d.openMinute,
    closeMinute: d.closeMinute,
    openDays: [...d.openDays].sort((a, b) => a - b),
    pricePerHourPaise: Math.round(toNumber(d.priceRupees) * 100),
  };
}

const STEP_SCHEMAS = [listingDetailsSchema, listingLocationSchema, listingHoursSchema] as const;

function stepError(step: number, d: ListingDraft, photos: PhotoDto[]): string | null {
  if (step === 3) {
    const missing = PHOTO_KINDS.filter((k) => !photos.some((p) => p.kind === k));
    return missing.length ? `Add at least one ${missing.map((k) => PHOTO_KIND_LABEL[k].toLowerCase()).join(" and one ")} photo.` : null;
  }
  const schema = STEP_SCHEMAS[step];
  if (!schema) return null;
  const result = schema.safeParse(toPayload(d));
  return result.success ? null : (result.error.issues[0]?.message ?? "Please check this step.");
}

const TIME_OPTIONS = Array.from({ length: 49 }, (_, i) => i * 30);
const selectClass =
  "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30";

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "h-11 rounded-full border px-4 text-sm font-medium transition-colors duration-150 active:scale-[0.97]",
        selected ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
      )}
    >
      {children}
    </button>
  );
}

function Counter({ id, label, hint, value, onChange }: { id: string; label: string; hint: string; value: number; onChange: (n: number) => void }) {
  return (
    <div className="space-y-2">
      <Label id={id}>{label}</Label>
      <div className="flex items-center gap-2" role="group" aria-labelledby={id}>
        <Button type="button" variant="outline" size="icon" className="size-11" onClick={() => onChange(Math.max(0, value - 1))} disabled={value === 0} aria-label={`Fewer ${label.toLowerCase()}`}>
          <Minus strokeWidth={1.75} />
        </Button>
        <span className="w-10 text-center font-heading text-xl font-semibold tabular-nums" aria-live="polite">
          {value}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="size-11"
          onClick={() => onChange(Math.min(MAX_SOCKETS, value + 1))}
          disabled={value === MAX_SOCKETS}
          aria-label={`More ${label.toLowerCase()}`}
        >
          <Plus strokeWidth={1.75} />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

export function ListingWizard({ listing, initialStep = 0, defaultCenter, defaultCity }: Props) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const isEdit = Boolean(listing);

  const [step, setStep] = useState(listing ? initialStep : 0);
  const [direction, setDirection] = useState(1);
  const [draft, setDraft] = useState<ListingDraft>(() => toDraft(listing, defaultCenter, defaultCity));
  const [listingId, setListingId] = useState<string | null>(listing?.id ?? null);
  const [photos, setPhotos] = useState<PhotoDto[]>(listing?.photos ?? []);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const update = useCallback((patch: Partial<ListingDraft>) => setDraft((d) => ({ ...d, ...patch })), []);

  function goTo(next: number) {
    setDirection(next > step ? 1 : -1);
    setError(null);
    setStep(next);
    window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
  }

  /** Show a server error inline on the step that owns the field. The draft stays as typed. */
  function showError(err: unknown, fallback: string) {
    const target = err instanceof ApiError && err.field ? FIELD_STEP[err.field] : undefined;
    if (target !== undefined && target !== step) goTo(target);
    setError(err instanceof ApiError ? err.message : fallback);
  }

  /** Creates the listing (hidden) or saves edits, so photos have a listing id to attach to. */
  async function save(): Promise<boolean> {
    const payload = toPayload(draft);
    try {
      const saved = listingId
        ? await api<ProviderListingDto>(`/api/provider/listings/${listingId}`, { method: "PATCH", body: payload })
        : await api<ProviderListingDto>("/api/provider/listings", { body: { ...payload, isActive: false } });
      setListingId(saved.id);
      setPhotos(saved.photos);
      return true;
    } catch (err) {
      showError(err, "Couldn't save. Please try again.");
      return false;
    }
  }

  async function next() {
    const problem = stepError(step, draft, photos);
    if (problem) {
      setError(problem);
      return;
    }
    if (step === 2) {
      setBusy(true);
      const ok = await save();
      setBusy(false);
      if (!ok) return;
    }
    goTo(step + 1);
  }

  async function finish() {
    if (!listingId) return;
    const problem = stepError(3, draft, photos);
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    try {
      if (!isEdit) await api(`/api/provider/listings/${listingId}`, { method: "PATCH", body: { isActive: true } });
      toast.success(isEdit ? "Listing updated." : "Your listing is live!");
      // The listings page is rendered per request, so a plain navigation already shows the new listing.
      router.push("/provider/listings");
    } catch (err) {
      showError(err, "Couldn't publish. Please try again.");
      setBusy(false);
    }
  }

  const price = Math.round(toNumber(draft.priceRupees) * 100) || 0;
  const priceOk = price >= MIN_PRICE_PAISE && price <= MAX_PRICE_PAISE;
  const watts = toNumber(draft.powerWatts);

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="no-scrollbar overflow-x-auto pb-2">
        <StepIndicator steps={STEPS} current={step} onStepClick={goTo} />
      </div>

      <div className="mt-6 rounded-xl border bg-card p-5 shadow-sm sm:p-6">
        <AnimatePresence mode="wait" initial={false} custom={direction}>
          <motion.div
            key={step}
            initial={{ opacity: 0, x: reduceMotion ? 0 : 16 * direction }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: reduceMotion ? 0 : -16 * direction }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <h2 className="text-xl font-semibold">{STEPS[step]}</h2>
            <div className="mt-5">
              {step === 0 && (
                <div className="space-y-5">
                  <div className="space-y-2">
                    <Label htmlFor="title">Title</Label>
                    <Input id="title" value={draft.title} onChange={(e) => update({ title: e.target.value })} placeholder="Green Villa Home Charger" className="h-11" maxLength={80} />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Textarea
                      id="description"
                      rows={4}
                      maxLength={600}
                      value={draft.description}
                      onChange={(e) => update({ description: e.target.value })}
                      placeholder="Covered driveway, easy to reverse in. Wall-mounted charger with a 5 m cable."
                    />
                    <p className="text-right text-xs text-subtle">{draft.description.length}/600</p>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <Counter
                      id="carSockets"
                      label="Car sockets"
                      hint="How many cars can charge at the same time."
                      value={draft.carSockets}
                      onChange={(carSockets) => update({ carSockets })}
                    />
                    <Counter
                      id="scooterPoints"
                      label="Scooter charging points"
                      hint="Plug points for two-wheelers and scooters."
                      value={draft.scooterPoints}
                      onChange={(scooterPoints) => update({ scooterPoints })}
                    />
                  </div>
                  {draft.carSockets > 0 && (
                    <fieldset className="space-y-2">
                      <legend className="text-sm font-medium">Car connector types</legend>
                      <div className="flex flex-wrap gap-2 pt-1">
                        {CONNECTOR_TYPES.map((c) => (
                          <Chip
                            key={c}
                            selected={draft.connectorTypes.includes(c)}
                            onClick={() =>
                              update({
                                connectorTypes: draft.connectorTypes.includes(c) ? draft.connectorTypes.filter((x) => x !== c) : [...draft.connectorTypes, c],
                              })
                            }
                          >
                            {CONNECTOR_LABEL[c]}
                          </Chip>
                        ))}
                      </div>
                    </fieldset>
                  )}
                  <div className="space-y-2">
                    <Label htmlFor="powerWatts">Total electricity capacity (watts)</Label>
                    <Input
                      id="powerWatts"
                      type="number"
                      inputMode="numeric"
                      min={500}
                      max={350000}
                      step={100}
                      value={draft.powerWatts}
                      onChange={(e) => update({ powerWatts: e.target.value })}
                      className="h-11 w-48"
                    />
                    <p className="text-xs text-muted-foreground">
                      {Number.isFinite(watts) && watts > 0 ? `${formatWatts(watts)} in total. ` : ""}A 15A home socket is about 3,300 W; a Type 2 wallbox is usually 7,400 W; a scooter charger
                      draws 500–1,000 W.
                    </p>
                  </div>
                </div>
              )}

              {step === 1 && <LocationStep draft={draft} update={update} />}

              {step === 2 && (
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="open">Opens at</Label>
                      <select id="open" className={selectClass} value={draft.openMinute} onChange={(e) => update({ openMinute: Number(e.target.value) })}>
                        {TIME_OPTIONS.slice(0, -1).map((m) => (
                          <option key={m} value={m}>
                            {minuteToLabel(m)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="close">Closes at</Label>
                      <select id="close" className={selectClass} value={draft.closeMinute} onChange={(e) => update({ closeMinute: Number(e.target.value) })}>
                        {TIME_OPTIONS.slice(1).map((m) => (
                          <option key={m} value={m}>
                            {minuteToLabel(m)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">Open on</legend>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {WEEKDAYS.map(({ day, short }) => (
                        <Chip
                          key={day}
                          selected={draft.openDays.includes(day)}
                          onClick={() => update({ openDays: draft.openDays.includes(day) ? draft.openDays.filter((d) => d !== day) : [...draft.openDays, day] })}
                        >
                          {short}
                        </Chip>
                      ))}
                    </div>
                  </fieldset>
                  <div className="space-y-2">
                    <Label htmlFor="price">Price per hour (₹)</Label>
                    <Input
                      id="price"
                      type="number"
                      inputMode="decimal"
                      min={MIN_PRICE_PAISE / 100}
                      max={MAX_PRICE_PAISE / 100}
                      step={0.5}
                      value={draft.priceRupees}
                      onChange={(e) => update({ priceRupees: e.target.value })}
                      className="h-11 w-40"
                    />
                    <p className="text-xs text-muted-foreground">
                      {priceOk
                        ? `A 30-minute booking costs ${formatINR(computeAmountPaise(price, 30))}; 2 hours costs ${formatINR(computeAmountPaise(price, 120))}. Plugo takes no commission.`
                        : "Between ₹3 and ₹10 per hour, the same for every socket. Plugo takes no commission."}
                    </p>
                  </div>
                </div>
              )}

              {step === 3 && listingId && <PhotosStep listingId={listingId} photos={photos} onChange={setPhotos} />}

              {step === 4 && (
                <div className="space-y-5 text-sm">
                  {[
                    {
                      step: 0,
                      title: "Details",
                      rows: [
                        ["Title", draft.title],
                        ["Car sockets", String(draft.carSockets)],
                        ["Scooter points", String(draft.scooterPoints)],
                        ...(draft.carSockets > 0 ? [["Connectors", draft.connectorTypes.map((c) => CONNECTOR_LABEL[c]).join(", ")]] : []),
                        ["Capacity", Number.isFinite(watts) ? formatWatts(watts) : "—"],
                      ],
                    },
                    {
                      step: 1,
                      title: "Location",
                      rows: [
                        ["Address", formatAddress(draft)],
                        ["Coordinates", formatCoords(draft.lat, draft.lng)],
                        ["Access", draft.accessInstructions || "—"],
                      ],
                    },
                    {
                      step: 2,
                      title: "Hours & price",
                      rows: [
                        ["Hours", `${minuteToLabel(draft.openMinute)} – ${minuteToLabel(draft.closeMinute)}`],
                        ["Days", WEEKDAYS.filter((w) => draft.openDays.includes(w.day)).map((w) => w.short).join(", ")],
                        ["Price", `${formatINR(price)} per hour`],
                      ],
                    },
                  ].map((section) => (
                    <section key={section.title} className="rounded-lg border p-4">
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold">{section.title}</h3>
                        <Button variant="ghost" className="h-11 px-3" onClick={() => goTo(section.step)}>
                          <Pencil strokeWidth={1.75} /> Edit
                        </Button>
                      </div>
                      <dl className="mt-2 grid gap-1.5">
                        {section.rows.map(([k, v]) => (
                          <div key={k} className="grid grid-cols-[104px_1fr] gap-2">
                            <dt className="text-muted-foreground">{k}</dt>
                            <dd className="break-words">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </section>
                  ))}
                  <section className="rounded-lg border p-4">
                    <div className="flex items-center justify-between">
                      <h3 className="font-semibold">Photos</h3>
                      <Button variant="ghost" className="h-11 px-3" onClick={() => goTo(3)}>
                        <Pencil strokeWidth={1.75} /> Edit
                      </Button>
                    </div>
                    {PHOTO_KINDS.map((kind) => {
                      const ofKind = photos.filter((p) => p.kind === kind);
                      return (
                        <div key={kind} className="mt-3">
                          <p className="text-muted-foreground">{PHOTO_KIND_LABEL[kind]}</p>
                          {ofKind.length === 0 ? (
                            <p className="mt-1 text-error">None yet. At least one is required.</p>
                          ) : (
                            <div className="mt-2 flex gap-2">
                              {ofKind.map((p) => (
                                // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
                                <img key={p.id} src={p.url} alt={p.altText} className="size-20 rounded-lg border object-cover" />
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </section>
                </div>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        <div className="mt-6">
          <FormError message={error} />
        </div>

        <div className="mt-4 flex items-center justify-between gap-3">
          <Button variant="outline" className="h-11 px-4" onClick={() => goTo(step - 1)} disabled={step === 0 || busy}>
            <ArrowLeft strokeWidth={1.75} /> Back
          </Button>
          {step < STEPS.length - 1 ? (
            <Button onClick={next} disabled={busy} className="bg-brand-gradient h-11 px-5 transition-transform duration-150 hover:opacity-95 active:scale-[0.97]">
              {busy ? "Saving…" : "Next"} {!busy && <ArrowRight strokeWidth={1.75} />}
            </Button>
          ) : (
            <Button onClick={finish} disabled={busy} className="bg-brand-gradient h-11 px-5 transition-transform duration-150 hover:opacity-95 active:scale-[0.97]">
              {busy ? "Publishing…" : isEdit ? "Save and finish" : "Publish listing"}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
