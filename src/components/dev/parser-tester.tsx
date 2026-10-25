"use client";

import { useState } from "react";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { formatINR } from "@/lib/money";
import type { ParsedAlert } from "@/server/bank-alerts/parser";

export function ParserTester() {
  const [raw, setRaw] = useState("");
  const [result, setResult] = useState<ParsedAlert | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function run() {
    setPending(true);
    setError(null);
    try {
      setResult(await api<ParsedAlert>("/api/dev/parse-test", { body: { rawText: raw } }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't parse. Try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-2">
      <div className="space-y-3">
        <Textarea rows={14} value={raw} onChange={(e) => setRaw(e.target.value)} placeholder="Paste the full text (or HTML) of one bank alert email…" aria-label="Alert text" className="font-mono text-xs" />
        <FormError message={error} />
        <Button onClick={run} disabled={pending || !raw.trim()} className="bg-brand-gradient h-11 px-5">
          {pending ? "Parsing…" : "Parse"}
        </Button>
      </div>
      <div className="rounded-xl border bg-card p-5 shadow-sm text-sm">
        {result ? (
          <dl className="grid gap-3">
            {[
              ["Status", result.parseStatus],
              ["Credit?", result.isCredit ? "Yes" : "No"],
              ["Amount", result.amountPaise === null ? "—" : formatINR(result.amountPaise)],
              ["UTR candidates", result.utrCandidates.join(", ") || "—"],
              ["A/c last 4", result.accountLast4 ?? "—"],
            ].map(([k, v]) => (
              <div key={k} className="grid grid-cols-[120px_1fr] gap-2">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-mono break-all">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-muted-foreground">The extracted amount, UTRs, last 4 digits and credit flag show up here. Nothing is saved.</p>
        )}
      </div>
    </div>
  );
}
