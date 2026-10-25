import { CircleCheck, Forward, Inbox, MailPlus } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertCard } from "@/components/dev/alert-card";
import { requirePageRole } from "@/server/auth/guards";
import { inboxKey, sameInbox } from "@/server/bank-alerts/trust";
import { db } from "@/server/db";
import { env } from "@/server/env";

export const metadata: Metadata = { title: "Auto-verify · Plugo", description: "Let Plugo confirm payments automatically from your bank's credit emails." };

async function AutoVerify() {
  const user = await requirePageRole("PROVIDER");
  const inbox = env.GMAIL_USER;
  const modeA = sameInbox(env.INBOX_OWNER_PROVIDER_EMAIL, user.email);
  const alerts = await db.bankAlert.findMany({
    where: {
      OR: [
        { matchedPayment: { booking: { providerId: user.id } } },
        { forwardedFor: { contains: inboxKey(user.email), mode: "insensitive" } },
        { fromAddress: inboxKey(user.email) },
      ],
    },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  const modes = [
    {
      icon: Inbox,
      title: "A. Direct",
      active: modeA,
      body: modeA
        ? `Active: ${inbox} is set as your own inbox, so your bank's alerts there are trusted for your bookings.`
        : `Easiest option: if ${inbox} is the Gmail that already gets your bank alerts, ask the Plugo team to link that inbox to your account (${user.email}).`,
    },
    {
      icon: Forward,
      title: "B. Auto-forward (recommended)",
      active: false,
      body: `In your Gmail: Settings → Forwarding → add ${inbox} and confirm. Then create a filter "from:(your bank's alert address)" → Forward to ${inbox}. Gmail keeps the bank's signature and adds your address, so alerts are tied to you.`,
    },
    {
      icon: MailPlus,
      title: "C. Manual forward",
      active: false,
      body: `Open one bank credit alert in ${user.email} and forward it to ${inbox}. Works for a one-off, but the forward must come from your login email.`,
    },
  ];

  return (
    <>
      <div className="mt-6 rounded-xl border bg-accent/40 p-5">
        <p className="text-sm text-muted-foreground">Project inbox</p>
        <p className="mt-1 font-mono text-lg font-semibold break-all">{inbox}</p>
        <p className="mt-2 text-sm text-muted-foreground">
          When a credit alert with the driver&apos;s UTR and the exact amount reaches this inbox, the booking confirms itself. If not, you can always confirm by hand from the dashboard.
        </p>
      </div>
      <ol className="mt-6 grid grid-cols-1 gap-3 md:grid-cols-3">
        {modes.map(({ icon: Icon, title, body, active }) => (
          <li key={title} className="rounded-xl border bg-card p-5 shadow-sm">
            <div className="flex items-center gap-2">
              <span className="grid size-11 place-items-center rounded-lg bg-accent text-accent-foreground">
                <Icon className="size-5" strokeWidth={1.75} />
              </span>
              <h2 className="font-semibold">{title}</h2>
              {active && <CircleCheck className="ml-auto size-5 text-success" strokeWidth={1.75} aria-label="Active" />}
            </div>
            <p className="mt-3 text-sm break-words text-muted-foreground">{body}</p>
          </li>
        ))}
      </ol>
      <section className="mt-10">
        <h2 className="text-xl font-semibold">Your last 5 alerts</h2>
        {alerts.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            No alerts linked to you yet. Set up one of the modes above, then ask someone to pay you ₹1 and submit the UTR.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
            {alerts.map((a) => (
              <AlertCard key={a.id} alert={a} showExcerpt={false} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}

export default function AutoVerifyPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Auto-verify payments</h1>
      <p className="mt-1.5 text-muted-foreground">Let Plugo confirm bookings from your bank&apos;s credit alert emails.</p>
      <Suspense fallback={<div className="mt-6 h-64 animate-shimmer rounded-xl bg-muted" aria-busy="true" />}>
        <AutoVerify />
      </Suspense>
    </main>
  );
}
