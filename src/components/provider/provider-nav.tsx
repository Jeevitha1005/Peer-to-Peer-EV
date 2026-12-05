"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/provider", label: "Dashboard", exact: true },
  { href: "/provider/bookings", label: "Bookings", exact: false },
  { href: "/provider/listings", label: "Listings", exact: false },
  { href: "/provider/auto-verify", label: "Auto-verify", exact: false },
  { href: "/provider/profile", label: "Profile", exact: false },
];

export function ProviderNav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
        <Link href="/" aria-label="Plugo home" className="flex h-11 shrink-0 items-center">
          <Logo />
        </Link>
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [mask-image:linear-gradient(90deg,black_80%,transparent)] sm:[mask-image:none]">
          <Link
            href="/search"
            className="inline-flex h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium text-primary hover:bg-accent hover:text-accent-foreground"
          >
            ← Find a charger
          </Link>
          {LINKS.map(({ href, label, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 shrink-0 items-center rounded-lg px-3 text-sm font-medium transition-colors",
                  active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </Link>
            );
          })}
        </div>
        <ThemeToggle />
        <LogoutButton compact className="h-11 shrink-0 px-3" />
      </nav>
    </header>
  );
}
