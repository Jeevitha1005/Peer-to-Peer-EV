"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/components/auth/logout-button";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/dev", label: "Status", match: ["/dev"], exact: true },
  { href: "/dev/tables/users", label: "Tables", match: ["/dev/tables", "/dev/emails", "/dev/bookings"], exact: false },
  { href: "/dev/alerts", label: "Bank alerts", match: ["/dev/alerts"], exact: false },
  { href: "/dev/reports", label: "Reports", match: ["/dev/reports"], exact: false },
  { href: "/dev/simulate", label: "Simulate", match: ["/dev/simulate"], exact: false },
  { href: "/dev/parser", label: "Parser", match: ["/dev/parser"], exact: false },
];

export function DevNav() {
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-xl">
      <nav className="mx-auto flex h-16 max-w-6xl items-center gap-3 px-4 sm:gap-6 sm:px-6">
        <Link href="/" aria-label="Plugo home" className="flex h-11 shrink-0 items-center">
          <Logo />
        </Link>
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [mask-image:linear-gradient(90deg,black_80%,transparent)] sm:[mask-image:none]">
          {LINKS.map(({ href, label, match, exact }) => {
            const active = exact ? pathname === href : match.some((m) => pathname.startsWith(m));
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
