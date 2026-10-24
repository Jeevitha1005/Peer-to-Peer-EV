import type { BankAlert } from "@/generated/prisma/client";
import { formatINR } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";

const GOOD = new Set(["MATCHED", "PARSED", "BANK_DIRECT", "BANK_FORWARDED", "PROVIDER_FORWARDED", "SIMULATED"]);
const WHY: Record<string, string> = {
  UNTRUSTED: "Sender not trusted: add the bank's domain to BANK_SENDER_DOMAINS, or check DMARC.",
  PROVIDER_MISMATCH: "Alert isn't tied to this provider: set INBOX_OWNER_PROVIDER_EMAIL (Mode A) or use Gmail forwarding (Mode B).",
  NO_PENDING_PAYMENT: "No payment waiting with this UTR (kept: a later UTR can still match it).",
  AMOUNT_MISMATCH: "Amount differs from the booking; the provider must confirm by hand.",
  ACCOUNT_MISMATCH: "Account last-4 differs from the provider's profile.",
  TOO_OLD: "Alert is older than the booking.",
};

function Tag({ value }: { value: string | null }) {
  if (!value) return <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">pending</span>;
  return (
    <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", GOOD.has(value) ? "bg-success/15 text-success" : "bg-warning/15 text-warning")}>{value}</span>
  );
}

export function AlertCard({ alert, showExcerpt = true }: { alert: BankAlert; showExcerpt?: boolean }) {
  return (
    <article className="rounded-xl border bg-card p-4 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Tag value={alert.trust} />
        <Tag value={alert.parseStatus} />
        <Tag value={alert.matchResult} />
        <span className="ml-auto text-xs text-muted-foreground">{formatDateTime(alert.receivedAt)}</span>
      </div>
      <p className="mt-2 truncate font-medium">{alert.subject ?? "(no subject)"}</p>
      <p className="truncate text-xs text-muted-foreground">
        {alert.source === "SIMULATED" ? "Simulated" : alert.fromAddress} {alert.dmarcPass ? "· DMARC pass" : "· no DMARC pass"}
        {alert.forwardedFor ? ` · forwarded for ${alert.forwardedFor}` : ""}
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div>
          <dt className="text-muted-foreground">Amount</dt>
          <dd className="font-medium">{alert.amountPaise === null ? "—" : formatINR(alert.amountPaise)}</dd>
        </div>
        <div className="col-span-2">
          <dt className="text-muted-foreground">UTR candidates</dt>
          <dd className="font-mono break-all">{alert.utrCandidates.join(", ") || "—"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">A/c last 4</dt>
          <dd className="font-medium">{alert.accountLast4 ?? "—"}</dd>
        </div>
      </dl>
      {alert.matchResult && WHY[alert.matchResult] && <p className="mt-3 rounded-lg bg-muted p-2 text-xs">{WHY[alert.matchResult]}</p>}
      {showExcerpt && alert.textExcerpt && (
        <details className="mt-3">
          <summary className="cursor-pointer text-xs text-muted-foreground">Text excerpt</summary>
          <p className="mt-2 max-h-48 overflow-auto rounded-lg bg-muted p-2 font-mono text-xs whitespace-pre-wrap">{alert.textExcerpt}</p>
        </details>
      )}
    </article>
  );
}
