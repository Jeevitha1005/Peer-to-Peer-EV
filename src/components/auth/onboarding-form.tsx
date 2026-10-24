"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { LogoutButton } from "@/components/auth/logout-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError } from "@/lib/api";
import { ROLE_HOME, ROLE_LABEL, type RoleName } from "@/lib/constants";
import { meUpdateSchema } from "@/lib/schemas";

type Props = {
  user: {
    email: string;
    role: RoleName;
    fullName: string | null;
    upiVpa: string | null;
    upiPayeeName: string | null;
    city: string | null;
    accountLast4: string | null;
  };
};

function Field(props: { id: string; label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <Label htmlFor={props.id}>{props.label}</Label>
      {props.children}
      {props.hint && <p className="text-xs text-muted-foreground">{props.hint}</p>}
    </div>
  );
}

/** First-login onboarding, and (mode="profile") the provider's profile page. */
export function OnboardingForm({ user, mode = "onboarding" }: Props & { mode?: "onboarding" | "profile" }) {
  const router = useRouter();
  const isProvider = user.role === "PROVIDER";
  const isProfile = mode === "profile";
  const [form, setForm] = useState({
    fullName: user.fullName ?? "",
    upiVpa: user.upiVpa ?? "",
    upiPayeeName: user.upiPayeeName ?? "",
    city: user.city ?? "",
    accountLast4: user.accountLast4 ?? "",
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const body = isProvider ? form : { fullName: form.fullName };
    const parsed = meUpdateSchema.safeParse(body);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the form.");
      return;
    }
    if (isProvider && (!form.upiVpa || !form.upiPayeeName || !form.city)) {
      setError("UPI ID, UPI name and city are required so drivers can pay you.");
      return;
    }
    setPending(true);
    try {
      await api("/api/me", { method: "PATCH", body });
      toast.success("Profile saved.");
      if (isProfile) {
        setPending(false);
        router.refresh();
        return;
      }
      router.replace(ROLE_HOME[user.role]);
      router.refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't save. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      <p className="text-sm font-medium text-primary">{isProfile ? user.email : ROLE_LABEL[user.role]}</p>
      <h1 className="mt-1 text-2xl font-semibold">
        {isProfile ? "Your profile" : isProvider ? "Set up your provider profile" : "Welcome to Jeev"}
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">
        {isProvider
          ? "Drivers pay this UPI ID directly. Jeev never handles the money."
          : `Logged in as ${user.email}. Tell us what to call you.`}
      </p>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <Field id="fullName" label="Full name">
          <Input id="fullName" autoComplete="name" value={form.fullName} onChange={set("fullName")} className="h-11" autoFocus />
        </Field>

        {isProvider && (
          <>
            <Field id="upiVpa" label="UPI ID" hint="For example yourname@okaxis or 9xxxxxxxxx@ybl.">
              <Input id="upiVpa" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="yourname@okaxis" value={form.upiVpa} onChange={set("upiVpa")} className="h-11" />
            </Field>
            <Field id="upiPayeeName" label="Name on that UPI ID" hint="Drivers see this name in their UPI app before paying.">
              <Input id="upiPayeeName" value={form.upiPayeeName} onChange={set("upiPayeeName")} className="h-11" />
            </Field>
            <Field id="city" label="City">
              <Input id="city" autoComplete="address-level2" value={form.city} onChange={set("city")} className="h-11" />
            </Field>
            <Field id="accountLast4" label="Last 4 digits of the linked bank account (optional)" hint="Helps match bank credit alerts to you automatically.">
              <Input id="accountLast4" inputMode="numeric" maxLength={4} value={form.accountLast4} onChange={set("accountLast4")} className="h-11 w-32" />
            </Field>
          </>
        )}

        <FormError message={error} />
        <Button type="submit" disabled={pending} className="bg-brand-gradient h-11 w-full text-base transition-transform duration-150 hover:opacity-95 active:scale-[0.97]">
          {pending ? "Saving…" : isProfile ? "Save profile" : "Save and continue"}
        </Button>
      </form>
      {!isProfile && (
        <div className="mt-4 flex justify-center">
          <LogoutButton className="h-11 border-0 px-4 text-muted-foreground shadow-none" />
        </div>
      )}
    </>
  );
}
