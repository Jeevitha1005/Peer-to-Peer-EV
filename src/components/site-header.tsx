import Link from "next/link";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getSession } from "@/server/auth/session";

const ROLE_LINK = { PROVIDER: { href: "/provider", label: "Dashboard" }, DEVELOPER: { href: "/dev", label: "Console" } } as const;

function LoginLink() {
  return (
    <Link href="/login" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
      Log in
    </Link>
  );
}

async function AccountLinks() {
  const session = await getSession();
  if (!session) return <LoginLink />;
  const role = session.user.role;
  const link = role === "USER" ? null : ROLE_LINK[role];
  return (
    <>
      {link && (
        <Link href={link.href} className={cn(buttonVariants({ variant: "ghost" }), "h-10 px-4")}>
          {link.label}
        </Link>
      )}
      <LogoutButton compact className="h-10 px-3" />
    </>
  );
}

/** Glass top nav for public pages. The account part reads the session, so it streams in. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Jeev home" className="shrink-0">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/search" className={cn(buttonVariants({ variant: "ghost" }), "hidden h-10 px-4 sm:inline-flex")}>
            Find a charger
          </Link>
          <Suspense fallback={<div className="h-10 w-20 animate-pulse rounded-lg bg-muted" aria-hidden />}>
            <AccountLinks />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}
