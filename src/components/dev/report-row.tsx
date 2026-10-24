"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { api, ApiError } from "@/lib/api";
import { REPORT_REASON_LABEL, REPORT_STATUSES, type ReportStatusName } from "@/lib/constants";
import { formatDateTime } from "@/lib/time";
import type { DevReportDto } from "@/server/reports/service";

const selectClass = "h-11 w-full rounded-lg border border-input bg-transparent px-2 text-sm dark:bg-input/30";

export function ReportRow({ report }: { report: DevReportDto }) {
  const router = useRouter();
  const [status, setStatus] = useState<ReportStatusName>(report.status);
  const [note, setNote] = useState(report.developerNote ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = status !== report.status || note !== (report.developerNote ?? "");

  async function save() {
    setSaving(true);
    try {
      await api(`/api/dev/reports/${report.id}`, { body: { status, developerNote: note } });
      toast.success("Report updated.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Couldn't update the report.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="border-t align-top">
      <td className="p-3 whitespace-nowrap">
        <span className="block">{formatDateTime(report.createdAt)}</span>
        <Link href={`/bookings/${report.bookingId}`} className="font-mono text-xs text-primary">
          {report.reference}
        </Link>
      </td>
      <td className="p-3">
        <span className="block font-medium">{report.listingTitle}</span>
        <span className="block text-xs text-muted-foreground">Provider: {report.providerEmail}</span>
        <span className="block text-xs text-muted-foreground">
          {report.openReportsForProvider} open for this provider{report.openReportsForProvider >= 3 ? " · trusted badge hidden" : ""}
        </span>
        <span className="block text-xs text-muted-foreground">Reporter: {report.reporterEmail}</span>
      </td>
      <td className="p-3">
        <span className="block font-medium">{REPORT_REASON_LABEL[report.reason]}</span>
        <span className="mt-1 block max-w-xs text-sm break-words whitespace-pre-line text-muted-foreground">{report.details}</span>
      </td>
      <td className="w-56 space-y-2 p-3">
        <select aria-label="Status" className={selectClass} value={status} onChange={(e) => setStatus(e.target.value as ReportStatusName)}>
          {REPORT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s.replace("_", " ")}
            </option>
          ))}
        </select>
        <Textarea aria-label="Developer note" rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (only developers see this)" />
        <Button className="h-11 w-full" disabled={!dirty || saving} onClick={save}>
          {saving ? "Saving…" : "Save"}
        </Button>
        {report.reviewedAt && <span className="block text-xs text-muted-foreground">Reviewed {formatDateTime(report.reviewedAt)}</span>}
      </td>
    </tr>
  );
}
