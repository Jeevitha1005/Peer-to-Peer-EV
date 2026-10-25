import type { Metadata } from "next";
import { Suspense } from "react";
import { SimulateForm } from "@/components/dev/simulate-form";
import { requirePageRole } from "@/server/auth/guards";
import { db } from "@/server/db";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "Simulate bank alert · Plugo dev", description: "Simulate a bank credit alert to test auto-verify." };

async function Simulator() {
  await requirePageRole("DEVELOPER");
  if (!env.DEV_TOOLS_ENABLED) {
    return <p className="mt-6 rounded-xl bg-muted p-6 text-sm">Developer tools are off. Set DEV_TOOLS_ENABLED=true in .env and restart.</p>;
  }
  const [providers, pending] = await Promise.all([
    db.user.findMany({ where: { role: "PROVIDER" }, orderBy: { createdAt: "asc" }, select: { id: true, email: true, fullName: true } }),
    db.payment.findMany({
      where: { status: "PENDING_VERIFICATION" },
      orderBy: { submittedAt: "desc" },
      take: 20,
      include: { booking: { select: { id: true, reference: true, providerId: true, provider: { select: { email: true } }, listing: { select: { title: true } } } } },
    }),
  ]);
  return (
    <SimulateForm
      providers={providers.map((p) => ({ id: p.id, label: p.fullName ? `${p.fullName} · ${p.email}` : p.email }))}
      pending={pending.map((p) => ({
        bookingId: p.booking.id,
        reference: p.booking.reference,
        utr: p.utr,
        amountPaise: p.amountPaise,
        providerId: p.booking.providerId,
        providerEmail: p.booking.provider.email,
        listingTitle: p.booking.listing.title,
      }))}
    />
  );
}

export default function DevSimulatePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Simulate bank alert</h1>
      <p className="mt-1.5 text-muted-foreground">Creates a SIMULATED credit alert and runs the real matcher. No real money needed.</p>
      <Suspense fallback={<div className="mt-6 h-64 animate-shimmer rounded-xl bg-muted" aria-busy="true" />}>
        <Simulator />
      </Suspense>
    </main>
  );
}
