import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertCard } from "@/components/dev/alert-card";
import { requirePageRole } from "@/server/auth/guards";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Bank alerts · Plugo dev" };

async function Alerts() {
  await requirePageRole("DEVELOPER");
  const alerts = await db.bankAlert.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  if (alerts.length === 0) {
    return (
      <p className="mt-8 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
        No alerts yet. The worker reads Gmail every IMAP_POLL_SECONDS, or try the simulator.
      </p>
    );
  }
  return (
    <div className="mt-6 grid gap-3 lg:grid-cols-2">
      {alerts.map((a) => (
        <AlertCard key={a.id} alert={a} />
      ))}
    </div>
  );
}

export default function DevAlertsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Bank alerts</h1>
      <p className="mt-1.5 text-muted-foreground">Latest 50 emails read from Gmail plus simulated ones. Reload to refresh.</p>
      <Suspense fallback={<div className="mt-6 h-64 animate-shimmer rounded-xl bg-muted" aria-busy="true" />}>
        <Alerts />
      </Suspense>
    </main>
  );
}
