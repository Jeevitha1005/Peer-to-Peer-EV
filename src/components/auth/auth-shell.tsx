import Link from "next/link";
import { Logo } from "@/components/logo";

export function AuthShell({ children, showLogo = true }: { children: React.ReactNode; showLogo?: boolean }) {
  return (
    <main className="relative flex flex-1 items-start justify-center overflow-hidden px-4 py-12 sm:items-center">
      <div
        aria-hidden
        className="bg-brand-gradient pointer-events-none absolute -top-48 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full opacity-10 blur-3xl"
      />
      <div className="relative w-full max-w-md">
        {showLogo && (
          <Link href="/" aria-label="Plugo home" className="mx-auto mb-8 flex h-11 w-fit items-center justify-center">
            <Logo />
          </Link>
        )}
        <div className="rounded-xl border bg-card p-6 shadow-xl shadow-foreground/5 sm:p-8">{children}</div>
      </div>
    </main>
  );
}

export function AuthFormSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-7 w-2/3 animate-shimmer rounded-lg bg-muted" />
      <div className="h-4 w-full animate-shimmer rounded-lg bg-muted" />
      <div className="h-11 w-full animate-shimmer rounded-lg bg-muted" />
      <div className="h-11 w-full animate-shimmer rounded-lg bg-muted" />
    </div>
  );
}
