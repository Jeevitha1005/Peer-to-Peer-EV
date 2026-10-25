"use client";

import { Camera, Copy, Crosshair, Radio, Smartphone } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/api";
import { GEO_OPTIONS } from "@/lib/location";
import { prepareListingPhoto, uploadPreparedPhoto, type PhotoInfo } from "@/lib/photo-prepare";
import { upiPayLink } from "@/lib/upi";
import { cn } from "@/lib/utils";

type Props = { upiVpa: string; payeeName: string };

const GEO_ERROR: Record<number, { name: string; fix: string }> = {
  1: {
    name: "PERMISSION_DENIED",
    fix: "Allow location: Chrome ⋮ → Settings → Site settings → Location → this site → Allow. Also check Android Settings → Apps → Chrome → Permissions → Location.",
  },
  2: { name: "POSITION_UNAVAILABLE", fix: "Turn on Location/GPS in quick settings, move near a window or outdoors, then try again." },
  3: { name: "TIMEOUT", fix: "No fix within 15 s. Go outdoors, turn on Google Location Accuracy, then try again." },
};

const time = (ms: number) => new Date(ms).toLocaleTimeString("en-IN", { hour12: false });
const kb = (bytes: number) => `${Math.round(bytes / 1024)} KB`;
const describe = (p: Partial<PhotoInfo>) => [p.width && p.height ? `${p.width}×${p.height}` : null, p.bytes !== undefined ? kb(p.bytes) : null, p.type].filter(Boolean).join(", ");

// Browser-only facts, read without an effect (and re-read on resize/rotate).
const subscribeResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};
const viewportSnapshot = () => `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`;

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Camera; children: React.ReactNode }) {
  return (
    <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm">
      <h2 className="flex items-center gap-2 text-xl font-semibold">
        <Icon className="size-5 text-primary" strokeWidth={1.75} /> {title}
      </h2>
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  );
}

function Row({ k, v, bad }: { k: string; v: string; bad?: boolean }) {
  return (
    <div className="flex flex-wrap justify-between gap-x-4 border-b py-2 last:border-0">
      <span className="text-muted-foreground">{k}</span>
      <span className={cn("font-mono break-all", bad && "text-error")}>{v}</span>
    </div>
  );
}

export function DiagnosticsPanel({ upiVpa, payeeName }: Props) {
  const viewport = useSyncExternalStore(subscribeResize, viewportSnapshot, () => "—");
  const env = useSyncExternalStore(
    () => () => {},
    () => JSON.stringify({ secure: window.isSecureContext, protocol: location.protocol, host: location.host, ua: navigator.userAgent }),
    () => "",
  );
  const facts = env ? (JSON.parse(env) as { secure: boolean; protocol: string; host: string; ua: string }) : null;

  const [permission, setPermission] = useState("checking…");
  const [fix, setFix] = useState<string>("not run");
  const [fixHint, setFixHint] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [watching, setWatching] = useState(false);
  const [watch, setWatch] = useState<{ count: number; last: number | null; lat?: number; lng?: number; acc?: number; error?: string }>({ count: 0, last: null });
  const watchId = useRef<number | null>(null);
  const [upiTapped, setUpiTapped] = useState<string>("not run");
  const [photo, setPhoto] = useState<{ original: string; resized: string; upload: string; url?: string }>({ original: "—", resized: "—", upload: "not run" });
  const cameraInput = useRef<HTMLInputElement>(null);

  const permissionsApi = useSyncExternalStore(
    () => () => {},
    () => "permissions" in navigator,
    () => true,
  );

  useEffect(() => {
    if (!("permissions" in navigator)) return;
    let status: PermissionStatus | null = null;
    const update = () => status && setPermission(status.state);
    navigator.permissions.query({ name: "geolocation" }).then(
      (s) => {
        status = s;
        update();
        s.addEventListener("change", update);
      },
      () => setPermission("query failed (not supported for geolocation here)"),
    );
    return () => status?.removeEventListener("change", update);
  }, []);

  useEffect(() => () => {
    if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
  }, []);

  function testLocation() {
    if (!("geolocation" in navigator)) {
      setFix("navigator.geolocation missing");
      return;
    }
    setLocating(true);
    setFixHint(null);
    const started = Date.now();
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setFix(
          `OK ${pos.coords.latitude.toFixed(6)}, ${pos.coords.longitude.toFixed(6)} ±${Math.round(pos.coords.accuracy)} m at ${time(pos.timestamp)} (took ${Date.now() - started} ms)`,
        );
      },
      (err) => {
        setLocating(false);
        const known = GEO_ERROR[err.code];
        setFix(`ERROR ${err.code} ${known?.name ?? "UNKNOWN"}: ${err.message || "(no message)"}`);
        setFixHint(known?.fix ?? null);
      },
      GEO_OPTIONS,
    );
  }

  function toggleWatch() {
    if (watchId.current !== null) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
      setWatching(false);
      return;
    }
    setWatch({ count: 0, last: null });
    watchId.current = navigator.geolocation.watchPosition(
      (pos) =>
        setWatch((w) => ({ count: w.count + 1, last: Date.now(), lat: pos.coords.latitude, lng: pos.coords.longitude, acc: pos.coords.accuracy })),
      (err) => setWatch((w) => ({ ...w, error: `ERROR ${err.code} ${GEO_ERROR[err.code]?.name ?? "UNKNOWN"}` })),
      { ...GEO_OPTIONS, maximumAge: 5_000 },
    );
    setWatching(true);
  }

  const upiLink = upiPayLink({ vpa: upiVpa, name: payeeName, amountPaise: 100, reference: "PLG-TEST" });

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${what} copied.`);
    } catch {
      toast.error("Couldn't copy. Long-press the text and copy it by hand.");
    }
  }

  async function testPhoto(file: File) {
    setPhoto({ original: "reading…", resized: "—", upload: "—" });
    // Exactly the wizard's pipeline: prepareListingPhoto → the same multipart upload → server checkListingPhoto + Storage.
    const prepared = await prepareListingPhoto(file);
    if (!prepared.ok) {
      setPhoto({ original: describe(prepared.original), resized: "—", upload: `REJECTED in browser: ${prepared.message}` });
      return;
    }
    setPhoto({ original: describe(prepared.original), resized: describe(prepared.resized), upload: "uploading…" });
    const started = Date.now();
    try {
      const res = await uploadPreparedPhoto<{ url: string; ms: number }>("/api/dev/test-photo", prepared.file, "CHARGER");
      setPhoto((p) => ({ ...p, upload: `OK in ${Date.now() - started} ms (server ${res.ms} ms)`, url: res.url }));
    } catch (err) {
      setPhoto((p) => ({ ...p, upload: err instanceof ApiError ? `FAILED ${err.status} ${err.code}: ${err.message}` : "FAILED (network)" }));
    } finally {
      if (cameraInput.current) cameraInput.current.value = "";
    }
  }

  const permissionText = permissionsApi ? permission : "not supported (navigator.permissions missing)";

  const summary = [
    `Plugo diagnostics ${new Date().toISOString()}`,
    `secure=${facts?.secure} protocol=${facts?.protocol} host=${facts?.host}`,
    `viewport=${viewport}`,
    `ua=${facts?.ua}`,
    `geo permission=${permissionText}`,
    `test location: ${fix}`,
    `watch: ${watching ? "on" : "off"}, updates=${watch.count}, last=${watch.last ? time(watch.last) : "—"}${watch.acc ? `, ±${Math.round(watch.acc)} m` : ""}${watch.error ? `, ${watch.error}` : ""}`,
    `upi: ${upiTapped} (link ${upiLink})`,
    `photo: original=${photo.original}; resized=${photo.resized}; upload=${photo.upload}`,
  ].join("\n");

  return (
    <div>
      <Section title="This browser" icon={Smartphone}>
        <Row k="Secure context" v={String(facts?.secure ?? "—")} bad={facts ? !facts.secure : false} />
        <Row k="Protocol" v={facts?.protocol ?? "—"} />
        <Row k="Host" v={facts?.host ?? "—"} />
        <Row k="Viewport" v={viewport} />
        <Row k="User agent" v={facts?.ua ?? "—"} />
      </Section>

      <Section title="Location" icon={Crosshair}>
        <Row k="Permission" v={permissionText} bad={permissionText === "denied"} />
        <Button onClick={testLocation} disabled={locating} className="h-14 w-full text-lg">
          {locating ? "Getting a fix… (up to 15 s)" : "Test location"}
        </Button>
        <p className={cn("font-mono text-base break-words", fix.startsWith("ERROR") && "text-error")}>{fix}</p>
        {fixHint && <p className="rounded-lg bg-warning/10 p-3 text-base">{fixHint}</p>}
        <Button variant="outline" onClick={toggleWatch} className={cn("h-14 w-full text-lg", watching && "border-primary text-primary")}>
          <Radio strokeWidth={1.75} /> {watching ? "Stop watching" : "Watch location"}
        </Button>
        <Row k="Updates" v={String(watch.count)} />
        <Row k="Last update" v={watch.last ? time(watch.last) : "—"} />
        {watch.lat !== undefined && <Row k="Last fix" v={`${watch.lat.toFixed(6)}, ${watch.lng?.toFixed(6)} ±${Math.round(watch.acc ?? 0)} m`} />}
        {watch.error && <p className="font-mono text-base text-error">{watch.error}</p>}
      </Section>

      <Section title="UPI link" icon={Smartphone}>
        <p className="text-base text-muted-foreground">
          ₹1.00 to <span className="font-mono">{upiVpa}</span> ({payeeName}), note PLG-TEST. Check the amount and the name your UPI app shows.
        </p>
        <a
          href={upiLink}
          onClick={() => setUpiTapped(`tapped at ${time(Date.now())}`)}
          className="bg-brand-gradient flex h-14 w-full items-center justify-center rounded-lg text-lg font-medium text-primary-foreground"
        >
          Test UPI link (₹1.00)
        </a>
        <Button variant="outline" onClick={() => void copy(upiVpa, "UPI ID")} className="h-14 w-full text-lg">
          <Copy strokeWidth={1.75} /> Copy UPI ID
        </Button>
      </Section>

      <Section title="Camera upload" icon={Camera}>
        <label className="flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border text-lg font-medium">
          <Camera className="size-5" strokeWidth={1.75} /> Test camera upload
          <input
            ref={cameraInput}
            type="file"
            accept="image/*"
            capture="environment"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void testPhoto(file);
            }}
          />
        </label>
        <Row k="Original" v={photo.original} />
        <Row k="Resized" v={photo.resized} />
        <Row k="Upload" v={photo.upload} bad={photo.upload.startsWith("FAILED") || photo.upload.startsWith("REJECTED")} />
        {photo.url && (
          // eslint-disable-next-line @next/next/no-img-element -- Supabase public URL
          <img src={photo.url} alt="Uploaded test photo" className="w-full rounded-lg border" />
        )}
      </Section>

      <Button onClick={() => void copy(summary, "Results")} className="bg-brand-gradient mt-6 h-14 w-full text-lg">
        <Copy strokeWidth={1.75} /> Copy all results
      </Button>
      <pre className="mt-3 overflow-x-auto rounded-lg bg-muted p-3 text-xs whitespace-pre-wrap">{summary}</pre>
    </div>
  );
}
