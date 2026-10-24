"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { AlertCard } from "@/components/dev/alert-card";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api";
import { formatINR } from "@/lib/money";
import type { BankAlert, MatchResult } from "@/generated/prisma/client";

type Pending = { bookingId: string; reference: string; utr: string; amountPaise: number; providerId: string; providerEmail: string; listingTitle: string };
type Props = { providers: { id: string; label: string }[]; pending: Pending[] };

const selectClass = "h-11 w-full rounded-lg border border-input bg-transparent px-3 text-sm dark:bg-input/30";

export function SimulateForm({ providers, pending }: Props) {
  const router = useRouter();
  const [form, setForm] = useState({ utr: "", amountRupees: "", providerId: providers[0]?.id ?? "", accountLast4: "" });
  const [result, setResult] = useState<BankAlert | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function simulate(body: { utr: string; amountRupees: number; providerId: string; accountLast4?: string }) {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ alert: BankAlert; matchResult: MatchResult | null }>("/api/dev/simulate-alert", { body });
      setResult(res.alert);
      if (res.matchResult === "MATCHED") toast.success("Matched — the booking is now CONFIRMED.");
      else toast(`Alert saved: ${res.matchResult ?? "no result"}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Simulation failed.");
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    void simulate({ utr: form.utr, amountRupees: Number(form.amountRupees), providerId: form.providerId, accountLast4: form.accountLast4 || undefined });
  }

  return (
    <div className="mt-6 grid gap-8 lg:grid-cols-2">
      <section>
        <h2 className="text-lg font-semibold">Payments waiting for verification</h2>
        {pending.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed p-6 text-sm text-muted-foreground">None. Book a slot as a User and submit a UTR first.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {pending.map((p) => (
              <li key={p.bookingId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm">
                <span className="min-w-0">
                  <span className="block font-medium">
                    {p.reference} · {formatINR(p.amountPaise)}
                  </span>
                  <span className="block truncate text-xs text-muted-foreground">
                    UTR <span className="font-mono">{p.utr}</span> · {p.listingTitle} · {p.providerEmail}
                  </span>
                </span>
                <Button className="h-10 px-3" disabled={busy} onClick={() => void simulate({ utr: p.utr, amountRupees: p.amountPaise / 100, providerId: p.providerId })}>
                  Simulate matching alert
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="text-lg font-semibold">Custom alert</h2>
        <form onSubmit={submit} className="mt-3 space-y-4 rounded-xl border bg-card p-5" noValidate>
          <div className="space-y-2">
            <Label htmlFor="sim-utr">UTR</Label>
            <Input id="sim-utr" inputMode="numeric" maxLength={12} value={form.utr} onChange={(e) => setForm({ ...form, utr: e.target.value.replace(/\D/g, "") })} className="h-11 font-mono" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="sim-amount">Amount (₹)</Label>
              <Input id="sim-amount" type="number" inputMode="decimal" step="0.01" value={form.amountRupees} onChange={(e) => setForm({ ...form, amountRupees: e.target.value })} className="h-11" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sim-last4">A/c last 4 (optional)</Label>
              <Input id="sim-last4" inputMode="numeric" maxLength={4} value={form.accountLast4} onChange={(e) => setForm({ ...form, accountLast4: e.target.value.replace(/\D/g, "") })} className="h-11" />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="sim-provider">Provider</Label>
            <select id="sim-provider" className={selectClass} value={form.providerId} onChange={(e) => setForm({ ...form, providerId: e.target.value })}>
              {providers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <FormError message={error} />
          <Button type="submit" disabled={busy || form.utr.length !== 12 || !form.amountRupees || !form.providerId} className="bg-brand-gradient h-11 w-full">
            {busy ? "Simulating…" : "Simulate bank alert"}
          </Button>
        </form>
        {result && (
          <div className="mt-4">
            <AlertCard alert={result} showExcerpt={false} />
          </div>
        )}
      </section>
    </div>
  );
}
