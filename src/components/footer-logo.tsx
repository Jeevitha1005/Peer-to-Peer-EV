"use client";

import { useRouter } from "next/navigation";
import { useCallback } from "react";
import { useTapUnlock } from "@/components/auth/use-tap-unlock";
import { Logo } from "@/components/logo";

/** Hidden Developer trigger: 5 taps within 3 s opens the login page with the Developer tab. */
export function FooterLogo() {
  const router = useRouter();
  const open = useCallback(() => router.push("/login?as=developer"), [router]);
  const onTap = useTapUnlock(open);
  return (
    <button type="button" onClick={onTap} aria-label="Plugo" className="flex h-11 w-fit cursor-default items-center select-none">
      <Logo className="text-foreground" />
    </button>
  );
}
