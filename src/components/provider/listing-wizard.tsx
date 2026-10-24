"use client";

import { ArrowLeft, ArrowRight, Pencil } from "lucide-react";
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
import { CONNECTOR_LABEL, CONNECTOR_TYPES, WEEKDAYS, type ConnectorName } from "@/lib/constants";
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
  connectorTypes: ConnectorName[];
  powerKw: string;
  lat: number;
  lng: number;
  addressLine: string;
  landmark: string;
  city: string;
  pincode: string;
  accessInstructions: string;
  openMinute: number;
  closeMinute: number;
  openDays: number[];
  priceRupees: string;
};

type Props = {
  listing?: ProviderListingDto;
  defaultCenter: { lat: number; lng: number };
  defaultCity: string;
};

function toDraft(l: ProviderListingDto | undefined, center: Props["defaultCenter"], city: string): ListingDraft {
  if (!l) {
    return {
      title: "",
      description: "",
      connectorTypes: [],
      powerKw: "7.4",
      lat: center.lat,
      lng: center.lng,
      addressLine: "",
      landmark: "",
      city,
      pincode: "",
      accessInstructions: "",
      openMinute: 8 * 60,
      closeMinute: 20 * 60,
      openDays: [1, 2, 3, 4, 5, 6, 7],
      priceRupees: "100",
    };
  }
  return {
    title: l.title,
    description: l.description,
    connectorTypes: l.connectorTypes,
    powerKw: String(l.powerWatts / 1000),
    lat: l.lat,
    lng: l.lng,
    addressLine: l.addressLine,
    landmark: l.landmark ?? "",
    city: l.city,
    pincode: l.pincode,
    accessInstructions: l.accessInstructions,
    openMinute: l.openMinute,
    closeMinute: l.closeMinute,
    openDays: l.openDays,
    priceRupees: String(l.pricePerHourPaise / 100),
  };
}

function toPayload(d: ListingDraft) {
  return {
    title: d.title,
    description: d.description,
    connectorTypes: d.connectorTypes,
    powerWatts: Math.round(Number(d.powerKw) * 1000),
    lat: d.lat,
    lng: d.lng,
    addressLine: d.addressLine,
    // Send "" (not undefined) so clearing the landmark while editing really clears it.
    landmark: d.landmark,
    city: d.city,
    pincode: d.pincode,
    accessInstructions: d.accessInstructions,
    openMinute: d.openMinute,
    closeMinute: d.closeMinute,
    openDays: [...d.openDays].sort((a, b) => a - b),
    pricePerHourPaise: Math.round(Number(d.priceRupees) * 100),
  };
}

const STEP_SCHEMAS = [listingDetailsSchema, listingLocationSchema, listingHoursSchema] as const;

function stepError(step: number, d: ListingDraft): string | null {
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

export function ListingWizard({ listing, defaultCenter, defaultCity }: Props) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const isEdit = Boolean(listing);

  const [step, setStep] = useState(0);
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
      setError(err instanceof ApiError ? err.message : "Couldn't save. Please try again.");
      return false;
    }
  }

  async function next() {
    const problem = stepError(step, draft);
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
    setBusy(true);
    try {
      if (!isEdit) await api(`/api/provider/listings/${listingId}`, { method: "PATCH", body: { isActive: true } });
      toast.success(isEdit ? "Listing updated." : "Your listing is live!");
      router.push("/provider/listings");
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't publish. Please try again.");
      setBusy(false);
    }
  }

  const price = Math.round(Number(draft.priceRupees) * 100) || 0;

  return (
    <div className="mx-auto w-full max-w-3xl">
      <div className="no-scrollbar overflow-x-auto pb-2">
        <StepIndicator steps={STEPS} current={step} onStepClick={goTo} />
      </div>

      <div className="mt-6 rounded-xl border bg-card p-5 shadow-sm sm:p-8">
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
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-medium">Connector types</legend>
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
                  <div className="space-y-2">
                    <Label htmlFor="powerKw">Charging power (kW)</Label>
                    <Input id="powerKw" type="number" inputMode="decimal" min={1} max={350} step={0.1} value={draft.powerKw} onChange={(e) => update({ powerKw: e.target.value })} className="h-11 w-40" />
                    <p className="text-xs text-muted-foreground">A 15A home socket is about 3.3 kW; a Type 2 wallbox is usually 7.4 kW.</p>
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
                    <Input id="price" type="number" inputMode="numeric" min={10} max={1000} step={1} value={draft.priceRupees} onChange={(e) => update({ priceRupees: e.target.value })} className="h-11 w-40" />
                    <p className="text-xs text-muted-foreground">
                      {price >= 1000
                        ? `A 30-minute booking costs ${formatINR(computeAmountPaise(price, 30))}; 90 minutes costs ${formatINR(computeAmountPaise(price, 90))}. Jeev takes no commission.`
                        : "Between ₹10 and ₹1,000 per hour. Jeev takes no commission."}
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
                        ["Connectors", draft.connectorTypes.map((c) => CONNECTOR_LABEL[c]).join(", ")],
                        ["Power", `${draft.powerKw} kW`],
                      ],
                    },
                    {
                      step: 1,
                      title: "Location",
                      rows: [
                        ["Address", [draft.addressLine, draft.landmark, `${draft.city} ${draft.pincode}`].filter(Boolean).join(", ")],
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
                          <div key={k} className="grid grid-cols-[96px_1fr] gap-2">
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
                    {photos.length === 0 ? (
                      <p className="mt-2 text-muted-foreground">No photos yet. Listings with photos get more bookings.</p>
                    ) : (
                      <div className="mt-3 flex gap-2">
                        {photos.map((p) => (
                          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
                          <img key={p.id} src={p.url} alt={p.altText} className="size-20 rounded-lg object-cover" />
                        ))}
                      </div>
                    )}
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
