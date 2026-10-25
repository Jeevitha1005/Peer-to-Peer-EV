import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionsPanel } from "@/components/dev/actions-panel";
import { AutoRefresh } from "@/components/dev/auto-refresh";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { requirePageRole } from "@/server/auth/guards";
import { getDevStatus } from "@/server/dev/console";
import { healthFrom, healthTones, type Tone } from "@/server/health";

export const metadata: Metadata = { title: "Developer console · Plugo", description: "Live status of the database, worker, Gmail and email outbox." };

function Dot({ tone }: { tone: Tone }) {
  return <span aria-hidden className={cn("inline-block size-2.5 rounded-full", tone === "good" ? "bg-success" : tone === "warn" ? "bg-warning" : "bg-error")} />;
}

const TONE_CARD: Record<Tone, string> = {
  good: "border-success/40 bg-success/5",
  warn: "border-warning/50 bg-warning/10",
  bad: "border-error/50 bg-error/10",
};

function Card({ title, tone, children }: { title: string; tone?: Tone; children: React.ReactNode }) {
  return (
    <section className={cn("rounded-xl border bg-card p-5 shadow-sm", tone && TONE_CARD[tone])}>
      <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>
      <div className="mt-2">{children}</div>
    </section>
  );
}

async function Status() {
  const dev = await requirePageRole("DEVELOPER");
  const s = await getDevStatus();
  // Same summary and thresholds as GET /api/health.
  const h = healthFrom(s);
  const tone = healthTones(h);
  const age = h.worker.heartbeatAgeSec;

  return (
    <>
      <AutoRefresh seconds={10} />
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card title="Database" tone={tone.db}>
          <p className="flex items-center gap-2 font-semibold">
            <Dot tone={tone.db} /> {s.db.ok ? `OK · ${s.db.ms} ms` : "Unreachable"}
          </p>
          {s.db.error && <p className="mt-1 text-xs break-words text-error">{s.db.error}</p>}
        </Card>
        <Card title="Worker heartbeat" tone={tone.worker}>
          <p className="flex items-center gap-2 font-semibold">
            <Dot tone={tone.worker} /> {age === null ? "Never seen" : `${age}s ago`}
          </p>
          {tone.worker !== "good" && <p className="mt-1 text-xs text-muted-foreground">Start it with pnpm dev or pnpm worker.</p>}
        </Card>
        <Card title="Gmail IMAP" tone={tone.imap}>
          <p className="flex items-center gap-2 font-semibold">
            <Dot tone={tone.imap} />
            {h.imap.lastPollAt ? formatDateTime(h.imap.lastPollAt) : "Not polled yet"}
          </p>
          {h.imap.lastError && <p className="mt-1 text-xs break-words text-error">{h.imap.lastError}</p>}
          {s.imap.pollRequested && <p className="mt-1 text-xs text-muted-foreground">Poll requested…</p>}
        </Card>
        <Card title="Email outbox" tone={tone.outbox}>
          <p className="flex items-center gap-2 font-semibold tabular-nums">
            <Dot tone={tone.outbox} /> {h.outbox.pending} pending · {s.outbox.SENT} sent ·{" "}
            <span className={h.outbox.failed ? "text-error" : ""}>{h.outbox.failed} failed</span>
          </p>
        </Card>
      </div>

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <Card title="Public URL (used in email links)">
          <p className="font-mono text-sm break-all">{s.publicBaseUrl}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {s.counts.users} users · {s.counts.listings} listings (<span className={s.counts.incompleteListings ? "text-warning" : ""}>{s.counts.incompleteListings} incomplete</span>) · {s.counts.bookings} bookings · {s.counts.alerts} bank alerts
          </p>
        </Card>
        <Card title="Flags">
          <dl className="grid gap-1 text-xs">
            {Object.entries(s.flags).map(([k, v]) => (
              <div key={k} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-2">
                <dt className="truncate font-mono text-muted-foreground">{k}</dt>
                <dd className="font-mono break-all">{String(v)}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>

      <section className="mt-6 rounded-xl border bg-card p-5 shadow-sm">
        <h2 className="font-semibold">Actions</h2>
        <div className="mt-3">
          <ActionsPanel defaultEmail={dev.email} />
        </div>
      </section>
    </>
  );
}

function StatusSkeleton() {
  return (
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true" aria-label="Loading status">
      {Array.from({ length: 4 }, (_, i) => (
        <div key={i} className="h-24 animate-shimmer rounded-xl bg-muted" />
      ))}
    </div>
  );
}

export default function DevHomePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Developer console</h1>
      <p className="mt-1.5 text-muted-foreground">Live status (refreshes every 10 s), tables, bank alerts and demo actions.</p>
      <Suspense fallback={<StatusSkeleton />}>
        <Status />
      </Suspense>
    </main>
  );
}
