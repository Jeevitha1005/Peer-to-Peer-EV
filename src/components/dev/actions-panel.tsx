"use client";

import { Database, Mail, RefreshCw, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";

type Action = "poll" | "email" | "seed" | "reset";

export function ActionsPanel({ defaultEmail }: { defaultEmail: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<Action | null>(null);
  const [to, setTo] = useState(defaultEmail);
  const [confirmReset, setConfirmReset] = useState(false);

  async function run(action: Action) {
    setBusy(action);
    try {
      if (action === "poll") {
        await api("/api/dev/imap-poll-now", { method: "POST" });
        toast.success("Asked the worker to poll Gmail now (within 5 s).");
      } else if (action === "email") {
        await api("/api/dev/test-email", { body: { to } });
        toast.success(`Test email queued to ${to}. The worker sends it within 5 s.`);
      } else if (action === "seed") {
        const r = await api<{ listings: number; warnings: string[] }>("/api/dev/seed", { method: "POST" });
        toast.success(`Seeded ${r.listings} demo listings.`);
        for (const w of r.warnings) toast.warning(w, { duration: 8000 });
      } else {
        await api("/api/dev/reset", { method: "POST" });
        toast.success("Demo data reset: bookings, payments, alerts and emails deleted. Users and listings kept.");
        setConfirmReset(false);
      }
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "That didn't work. Check the server log.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={busy !== null} onClick={() => run("poll")}>
          <RefreshCw strokeWidth={1.75} /> {busy === "poll" ? "Requesting…" : "Poll Gmail now"}
        </Button>
        <Button variant="outline" disabled={busy !== null} onClick={() => run("seed")}>
          <Database strokeWidth={1.75} /> {busy === "seed" ? "Seeding…" : "Seed demo data"}
        </Button>
        {confirmReset ? (
          <>
            <Button variant="destructive" disabled={busy !== null} onClick={() => run("reset")}>
              <Trash2 strokeWidth={1.75} /> {busy === "reset" ? "Resetting…" : "Yes, delete bookings & emails"}
            </Button>
            <Button variant="ghost" disabled={busy !== null} onClick={() => setConfirmReset(false)}>
              Keep data
            </Button>
          </>
        ) : (
          <Button variant="outline" disabled={busy !== null} onClick={() => setConfirmReset(true)}>
            <Trash2 strokeWidth={1.75} /> Reset demo data
          </Button>
        )}
      </div>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void run("email");
        }}
      >
        <Input type="email" value={to} onChange={(e) => setTo(e.target.value)} aria-label="Send test email to" className="h-11 sm:max-w-xs" />
        <Button type="submit" variant="outline" disabled={busy !== null || !to}>
          <Mail strokeWidth={1.75} /> {busy === "email" ? "Queuing…" : "Send test email"}
        </Button>
      </form>
    </div>
  );
}
