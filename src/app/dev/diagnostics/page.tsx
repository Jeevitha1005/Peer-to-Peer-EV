import type { Metadata } from "next";
import { Suspense } from "react";
import { DiagnosticsPanel } from "@/components/dev/diagnostics-panel";
import { requirePageRole } from "@/server/auth/guards";
import { db } from "@/server/db";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "Diagnostics · Plugo dev", description: "Phone checks for location, UPI links and camera uploads." };

/** Hidden phone-test page (not in the dev nav): open /dev/diagnostics on the phone over the tunnel. */
async function Diagnostics() {
  await requirePageRole("DEVELOPER");
  const provider = await db.user.findFirst({ where: { upiVpa: env.SEED_PROVIDER_UPI }, select: { upiPayeeName: true, fullName: true } });
  return <DiagnosticsPanel upiVpa={env.SEED_PROVIDER_UPI} payeeName={provider?.upiPayeeName ?? provider?.fullName ?? "Plugo test"} />;
}

export default function DiagnosticsPage() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 px-4 py-8 text-lg">
      <h1 className="text-3xl font-semibold">Phone diagnostics</h1>
      <p className="mt-1.5 text-base text-muted-foreground">Run each test, then tap “Copy all results” and paste the text back.</p>
      <Suspense fallback={<div className="mt-6 h-96 animate-shimmer rounded-xl bg-muted" aria-busy="true" />}>
        <Diagnostics />
      </Suspense>
    </main>
  );
}
