import Link from "next/link";
import { Suspense } from "react";
import { LogoutButton } from "@/components/auth/logout-button";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getSession } from "@/server/auth/session";

function LoginLink() {
  return (
    <Link href="/login" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-4")}>
      Log in
    </Link>
  );
}

async function AccountLinks() {
  const session = await getSession();
  if (!session) return <LoginLink />;
  const role = session.user.role;
  return (
    <>
      {role === "DEVELOPER" ? (
        <Link href="/dev" className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-3 sm:px-4")}>
          Console
        </Link>
      ) : (
        <>
          <Link href="/bookings" className={cn(buttonVariants({ variant: "ghost" }), "h-11 px-3 sm:px-4")}>
            My bookings
          </Link>
          <Link href="/provider" className={cn(buttonVariants({ variant: "outline" }), "h-11 px-3 sm:px-4")}>
            Host Mode
          </Link>
        </>
      )}
      <LogoutButton compact className="h-11 px-3" />
    </>
  );
}

/** Glass top nav for public pages. The account part reads the session, so it streams in. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href="/" aria-label="Plugo home" className="flex h-11 shrink-0 items-center">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <Link href="/search" className={cn(buttonVariants({ variant: "ghost" }), "hidden h-11 px-4 sm:inline-flex")}>
            Find a charger
          </Link>
          <Link href="/support" className={cn(buttonVariants({ variant: "ghost" }), "hidden h-11 px-4 md:inline-flex")}>
            Support
          </Link>
          <ThemeToggle />
          <Suspense fallback={<div className="h-11 w-20 animate-shimmer rounded-lg bg-muted" aria-hidden />}>
            <AccountLinks />
          </Suspense>
        </div>
      </nav>
    </header>
  );
}
