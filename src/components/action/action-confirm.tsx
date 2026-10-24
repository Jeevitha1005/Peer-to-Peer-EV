"use client";

import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";

/** The POST happens only on this click, never on page load (email scanners open links). */
export function ActionConfirm({ token, purpose, label }: { token: string; purpose: "CONFIRM_PAYMENT" | "REJECT_PAYMENT"; label: string }) {
  const [state, setState] = useState<"idle" | "pending" | "done">("idle");
  const [error, setError] = useState<string | null>(null);

  async function go() {
    setState("pending");
    setError(null);
    try {
      await api(`/api/actions/${token}`, { method: "POST" });
      setState("done");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setState("idle");
    }
  }

  if (state === "done") {
    return (
      <p className="flex items-center gap-2 rounded-lg bg-success/10 p-4 text-sm font-medium text-success">
        <CircleCheck className="size-5" strokeWidth={1.75} />
        {purpose === "CONFIRM_PAYMENT" ? "Done. The booking is confirmed and the driver has the address." : "Done. The driver has been told the payment didn't arrive."}
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <FormError message={error} />
      <Button
        onClick={go}
        disabled={state === "pending"}
        variant={purpose === "CONFIRM_PAYMENT" ? "default" : "destructive"}
        className={purpose === "CONFIRM_PAYMENT" ? "bg-brand-gradient h-12 w-full text-base" : "h-12 w-full text-base"}
      >
        {state === "pending" ? "Saving…" : label}
      </Button>
    </div>
  );
}
