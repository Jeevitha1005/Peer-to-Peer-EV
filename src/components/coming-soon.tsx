import Link from "next/link";
import { LogoutButton } from "@/components/auth/logout-button";
import { Logo } from "@/components/logo";

/** Temporary landing page for a role home until its phase is built. */
export function ComingSoon({ title, body, showLogout = true }: { title: string; body: string; showLogout?: boolean }) {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-6 px-4 py-16 text-center">
      <Link href="/" aria-label="Jeev home">
        <Logo />
      </Link>
      <div className="w-full rounded-xl border bg-card p-8 shadow-sm">
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="mt-2 text-muted-foreground">{body}</p>
      </div>
      {showLogout && <LogoutButton />}
    </main>
  );
}

export function PageSkeleton() {
  return (
    <main className="mx-auto w-full max-w-xl flex-1 space-y-4 px-4 py-16" aria-busy="true" aria-label="Loading">
      <div className="mx-auto h-8 w-28 animate-pulse rounded-lg bg-muted" />
      <div className="h-32 w-full animate-pulse rounded-xl bg-muted" />
    </main>
  );
}
