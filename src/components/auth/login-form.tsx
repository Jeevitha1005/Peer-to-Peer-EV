"use client";

import { ArrowRight, Mail } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { FormError } from "@/components/auth/form-error";
import { useTapUnlock } from "@/components/auth/use-tap-unlock";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api, ApiError } from "@/lib/api";
import { ROLE_LABEL, safeNext, type RoleName } from "@/lib/constants";
import { emailSchema } from "@/lib/schemas";
import { cn } from "@/lib/utils";

const COPY: Record<RoleName, { title: string; hint: string }> = {
  USER: { title: "Sign in to Plugo", hint: "One account lets you both book chargers and host your own. No password needed." },
  PROVIDER: { title: "Sign in to Plugo", hint: "One account lets you both book chargers and host your own. No password needed." },
  DEVELOPER: { title: "Developer console", hint: "Only approved developer emails can log in here." },
};

function roleFromParam(as: string | null): RoleName {
  if (as === "provider") return "PROVIDER";
  if (as === "developer") return "DEVELOPER";
  return "USER";
}

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const initialRole = roleFromParam(params.get("as"));

  const [role, setRole] = useState<RoleName>(initialRole);
  const [showDev, setShowDev] = useState(initialRole === "DEVELOPER");
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const unlockDev = useCallback(() => {
    setShowDev(true);
    setRole("DEVELOPER");
    setError(null);
    toast("Developer tab unlocked");
  }, []);
  const onLogoTap = useTapUnlock(unlockDev);

  const roles: RoleName[] = showDev ? ["USER", "PROVIDER", "DEVELOPER"] : ["USER", "PROVIDER"];

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const parsed = emailSchema.safeParse(email);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email address.");
      return;
    }
    setPending(true);
    try {
      await api("/api/auth/otp/request", { body: { email: parsed.data, role } });
      const q = new URLSearchParams({ email: parsed.data, role });
      const next = safeNext(params.get("next"));
      if (next) q.set("next", next);
      router.push(`/login/verify?${q}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setPending(false);
    }
  }

  return (
    <>
      {/* Tapping the logo 5 times within 3 s reveals the hidden Developer tab. */}
      <button type="button" onClick={onLogoTap} aria-label="Plugo" className="mx-auto mb-6 flex h-11 items-center justify-center select-none">
        <Logo />
      </button>

      <Tabs
        value={role}
        onValueChange={(value) => {
          setRole(value as RoleName);
          setError(null);
        }}
      >
        <TabsList variant="line" className="h-auto! w-full justify-start border-b">
          {roles.map((r) => (
            <TabsTrigger key={r} value={r} className={cn("min-h-11 pb-2 after:hidden", r === "DEVELOPER" && "animate-in duration-300 fade-in")}>
              {ROLE_LABEL[r]}
              {role === r && (
                <motion.span
                  layoutId="login-tab-underline"
                  className="absolute inset-x-1 -bottom-[5px] h-0.5 rounded-full bg-primary"
                  transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="mt-6">
        <h1 className="text-2xl font-semibold">{COPY[role].title}</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">{COPY[role].hint}</p>
      </div>

      <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" strokeWidth={1.75} />
            <Input
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              placeholder={role === "PROVIDER" ? "you+provider@gmail.com" : "you@gmail.com"}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "login-error" : undefined}
              className="h-11 pl-9"
              autoFocus
            />
          </div>
          <FormError id="login-error" message={error} />
        </div>
        <Button type="submit" disabled={pending} className="bg-brand-gradient h-11 w-full text-base transition-transform duration-150 hover:opacity-95 active:scale-[0.97]">
          {pending ? "Sending code…" : "Send code"}
          {!pending && <ArrowRight strokeWidth={1.75} />}
        </Button>
      </form>
    </>
  );
}
