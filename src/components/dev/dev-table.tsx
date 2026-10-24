import Link from "next/link";
import { Suspense } from "react";
import { formatINR } from "@/lib/money";
import { formatDateTime } from "@/lib/time";
import { cn } from "@/lib/utils";
import { requirePageRole } from "@/server/auth/guards";
import { DEV_TABLES, listDevTable, type DevTable } from "@/server/dev/console";

const LABEL: Record<DevTable, string> = {
  users: "Users",
  listings: "Listings",
  bookings: "Bookings",
  payments: "Payments",
  alerts: "Bank alerts",
  emails: "Email outbox",
};

/** A few columns per table; the full row is always in the JSON viewer. */
const COLUMNS: Record<DevTable, string[]> = {
  users: ["email", "role", "fullName", "upiVpa", "city", "createdAt"],
  listings: ["title", "city", "pricePerHourPaise", "isActive", "createdAt"],
  bookings: ["reference", "status", "startAt", "amountPaise", "confirmedVia", "createdAt"],
  payments: ["utr", "status", "amountPaise", "verifiedVia", "submittedAt"],
  alerts: ["trust", "parseStatus", "matchResult", "amountPaise", "fromAddress", "receivedAt"],
  emails: ["template", "toEmail", "status", "attempts", "lastError", "createdAt"],
};

export const DEV_TABLE_PATH: Record<DevTable, string> = {
  users: "/dev/tables/users",
  listings: "/dev/tables/listings",
  bookings: "/dev/bookings",
  payments: "/dev/tables/payments",
  alerts: "/dev/alerts",
  emails: "/dev/emails",
};

function cell(key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (value instanceof Date) return formatDateTime(value);
  if (key.endsWith("Paise") && typeof value === "number") return formatINR(value);
  return String(value);
}

async function Rows({ table }: { table: DevTable }) {
  await requirePageRole("DEVELOPER");
  const rows = await listDevTable(table, 50);
  if (rows.length === 0) return <p className="mt-6 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">No rows yet.</p>;
  const cols = COLUMNS[table];
  return (
    <div className="mt-6 overflow-x-auto rounded-xl border bg-card">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="border-b bg-muted/50 text-xs text-muted-foreground">
          <tr>
            {cols.map((c) => (
              <th key={c} className="px-3 py-2 font-medium">
                {c}
              </th>
            ))}
            <th className="px-3 py-2 font-medium">row</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, i) => (
            <tr key={String(row.id ?? i)} className="align-top">
              {cols.map((c) => (
                <td key={c} className="max-w-[220px] truncate px-3 py-2" title={cell(c, row[c])}>
                  {cell(c, row[c])}
                </td>
              ))}
              <td className="px-3 py-2">
                <details>
                  <summary className="cursor-pointer text-xs text-primary">JSON</summary>
                  <pre className="mt-2 max-h-72 max-w-[min(80vw,560px)] overflow-auto rounded-lg bg-muted p-2 text-xs">{JSON.stringify(row, null, 2)}</pre>
                </details>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DevTablePage({ table }: { table: DevTable }) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Tables</h1>
      <p className="mt-1.5 text-muted-foreground">Latest 50 rows, read-only. OTP codes and email-link tokens are redacted.</p>
      <nav className="no-scrollbar -mx-1 mt-5 flex gap-2 overflow-x-auto px-1 pb-1" aria-label="Tables">
        {DEV_TABLES.map((t) => (
          <Link
            key={t}
            href={DEV_TABLE_PATH[t]}
            aria-current={t === table ? "page" : undefined}
            className={cn(
              "inline-flex h-11 shrink-0 items-center rounded-full border px-4 text-sm font-medium transition-colors",
              t === table ? "border-primary bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {LABEL[t]}
          </Link>
        ))}
      </nav>
      <Suspense fallback={<div className="mt-6 h-64 animate-shimmer rounded-xl bg-muted" aria-busy="true" aria-label="Loading rows" />}>
        <Rows table={table} />
      </Suspense>
    </main>
  );
}
