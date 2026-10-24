"use client";

import { REGEXP_ONLY_DIGITS } from "input-otp";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { api, ApiError } from "@/lib/api";
import { OTP_LENGTH, OTP_RESEND_SEC, ROLE_LABEL, safeNext } from "@/lib/constants";
import { roleSchema } from "@/lib/schemas";

export function VerifyForm() {
  const params = useSearchParams();
  const router = useRouter();
  const email = params.get("email") ?? "";
  const role = roleSchema.safeParse(params.get("role")).data ?? "USER";
  const next = safeNext(params.get("next"));

  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [resendIn, setResendIn] = useState(OTP_RESEND_SEC);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const backHref = `/login?${new URLSearchParams({ as: role.toLowerCase(), email, ...(next ? { next } : {}) })}`;

  if (!email) {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-2xl font-semibold">Start from the login page</h1>
        <p className="text-sm text-muted-foreground">We need your email before we can send a code.</p>
        <Link href="/login" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
          Go to login
        </Link>
      </div>
    );
  }

  async function verify(value: string) {
    setPending(true);
    setError(null);
    try {
      const res = await api<{ next: string }>("/api/auth/otp/verify", { body: { email, role, code: value } });
      toast.success("You're logged in.");
      router.replace(res.next === "/onboarding" ? res.next : (next ?? res.next));
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setCode("");
      setPending(false);
    }
  }

  async function resend() {
    setError(null);
    try {
      await api("/api/auth/otp/request", { body: { email, role } });
      setResendIn(OTP_RESEND_SEC);
      setCode("");
      toast.success("New code sent. Check your inbox.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't send a new code. Please try again.");
    }
  }

  return (
    <>
      <Link href={backHref} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" strokeWidth={1.75} />
        Change email
      </Link>
      <h1 className="mt-4 text-2xl font-semibold">Check your email</h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        We sent a 6-digit code to <span className="font-medium text-foreground">{email}</span> for the {ROLE_LABEL[role]} account. It&apos;s valid for 10 minutes.
      </p>

      <div className="mt-6 flex flex-col items-center gap-3">
        <InputOTP
          maxLength={OTP_LENGTH}
          value={code}
          onChange={setCode}
          onComplete={verify}
          pattern={REGEXP_ONLY_DIGITS}
          inputMode="numeric"
          autoComplete="one-time-code"
          disabled={pending}
          autoFocus
          aria-label="6-digit code"
          aria-invalid={error ? true : undefined}
        >
          <InputOTPGroup className="gap-2">
            {Array.from({ length: OTP_LENGTH }, (_, i) => (
              <InputOTPSlot key={i} index={i} className="size-11 rounded-lg border text-lg font-semibold sm:size-12" aria-invalid={error ? true : undefined} />
            ))}
          </InputOTPGroup>
        </InputOTP>
        <FormError message={error} />
        {pending && <p className="text-sm text-muted-foreground">Checking your code…</p>}
      </div>

      <div className="mt-6 flex flex-col gap-3">
        <Button
          onClick={() => verify(code)}
          disabled={pending || code.length !== OTP_LENGTH}
          className="bg-brand-gradient h-11 w-full text-base transition-transform duration-150 hover:opacity-95 active:scale-[0.97]"
        >
          {pending ? "Verifying…" : "Verify and log in"}
        </Button>
        <Button variant="ghost" onClick={resend} disabled={resendIn > 0 || pending} className="h-11 w-full">
          {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
        </Button>
      </div>
    </>
  );
}
