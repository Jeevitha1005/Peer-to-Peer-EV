import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ActionConfirm } from "@/components/action/action-confirm";
import { AuthFormSkeleton, AuthShell } from "@/components/auth/auth-shell";
import { formatINR } from "@/lib/money";
import { getActionTokenInfo } from "@/server/payments/service";

export const metadata: Metadata = { title: "Confirm payment · Plugo", description: "Confirm or reject a driver's UPI payment from your email link.", robots: { index: false } };

type Params = { params: Promise<{ token: string }> };

// GET never changes data: this page only shows the details; the button POSTs.
async function Action({ params }: Params) {
  const { token } = await params;
  const info = await getActionTokenInfo(token);

  if (!info) {
    return (
      <div className="space-y-3 text-center">
        <h1 className="text-2xl font-semibold">Link not valid</h1>
        <p className="text-sm text-muted-foreground">This link is broken or was copied incompletely. Open your dashboard to check payments.</p>
        <Link href="/provider" className="text-sm font-medium text-primary">
          Go to dashboard
        </Link>
      </div>
    );
  }

  const confirm = info.purpose === "CONFIRM_PAYMENT";
  return (
    <div className="space-y-5">
      <div>
        <p className="font-mono text-sm text-muted-foreground">{info.reference}</p>
        <h1 className="mt-1 text-2xl font-semibold">{confirm ? "Did you receive this payment?" : "Mark this payment as not received?"}</h1>
      </div>
      <dl className="grid gap-2 rounded-lg border p-4 text-sm">
        {[
          ["From", info.userName],
          ["Amount", formatINR(info.amountPaise)],
          ["UTR", info.utr ?? "—"],
          ["Charger", info.listingTitle],
        ].map(([k, v]) => (
          <div key={k} className="grid grid-cols-[80px_1fr] gap-2">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className={k === "UTR" ? "font-mono font-semibold" : "font-medium"}>{v}</dd>
          </div>
        ))}
      </dl>
      {info.usable ? (
        <>
          <p className="text-sm text-muted-foreground">
            {confirm
              ? "Only confirm after you see this UTR and amount in your bank or UPI app."
              : "The driver will be told the payment didn't reach you and asked to contact you."}
          </p>
          <ActionConfirm token={token} purpose={info.purpose} label={confirm ? "Payment received — allow booking" : "Not received"} />
        </>
      ) : (
        <p className="rounded-lg bg-muted p-4 text-sm">{info.problem}</p>
      )}
    </div>
  );
}

export default function ActionPage({ params }: Params) {
  return (
    <AuthShell>
      <Suspense fallback={<AuthFormSkeleton />}>
        <Action params={params} />
      </Suspense>
    </AuthShell>
  );
}
