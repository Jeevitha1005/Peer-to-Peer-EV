import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Flag } from "lucide-react";
import { ReportRow } from "@/components/dev/report-row";
import { EmptyState } from "@/components/empty-state";
import { REPORT_REASON_LABEL, REPORT_REASONS, REPORT_STATUSES } from "@/lib/constants";
import { reportListQuerySchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";
import { requirePageRole } from "@/server/auth/guards";
import { listReports } from "@/server/reports/service";

export const metadata: Metadata = { title: "Reports · Plugo dev", description: "Provider reports filed by drivers." };

type SearchParams = Promise<{ status?: string; reason?: string }>;

const chip = (active: boolean) =>
  cn(
    "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors",
    active ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
  );

function href(next: { status?: string; reason?: string }) {
  const q = new URLSearchParams(Object.entries(next).filter((e): e is [string, string] => Boolean(e[1])));
  return `/dev/reports${q.size ? `?${q}` : ""}`;
}

async function Reports({ searchParams }: { searchParams: SearchParams }) {
  await requirePageRole("DEVELOPER");
  const parsed = reportListQuerySchema.safeParse(await searchParams);
  const filter = parsed.success ? parsed.data : {};
  const reports = await listReports(filter);

  return (
    <>
      <div className="no-scrollbar mt-6 flex gap-2 overflow-x-auto pb-1" aria-label="Filter by status">
        <Link href={href({ reason: filter.reason })} className={chip(!filter.status)}>
          All statuses
        </Link>
        {REPORT_STATUSES.map((s) => (
          <Link key={s} href={href({ status: s, reason: filter.reason })} className={chip(filter.status === s)}>
            {s.replace("_", " ")}
          </Link>
        ))}
      </div>
      <div className="no-scrollbar mt-2 flex gap-2 overflow-x-auto pb-1" aria-label="Filter by reason">
        <Link href={href({ status: filter.status })} className={chip(!filter.reason)}>
          Any reason
        </Link>
        {REPORT_REASONS.map((r) => (
          <Link key={r} href={href({ status: filter.status, reason: r })} className={chip(filter.reason === r)}>
            {REPORT_REASON_LABEL[r]}
          </Link>
        ))}
      </div>

      {reports.length === 0 ? (
        <EmptyState
          className="mt-6"
          icon={Flag}
          title="No reports match these filters"
          body="Drivers report problems from their booking page. Clear the filters to see every report."
          action={{ href: "/dev/reports", label: "Clear filters" }}
        />
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border bg-card">
          <table className="w-full min-w-[860px] text-left text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr>
                <th className="p-3 font-medium">Filed</th>
                <th className="p-3 font-medium">Charger & people</th>
                <th className="p-3 font-medium">Problem</th>
                <th className="p-3 font-medium">Status & note</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <ReportRow key={r.id} report={r} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

export default function DevReportsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Provider reports</h1>
      <p className="mt-1.5 text-muted-foreground">
        Filed by drivers about their own bookings. 3 or more OPEN reports quietly hide a provider&apos;s &quot;Trusted provider&quot; badge.
      </p>
      <Suspense fallback={<div className="mt-6 h-64 animate-shimmer rounded-xl bg-muted" aria-busy="true" />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
