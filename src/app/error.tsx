"use client";

import { RotateCw, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const RELOAD_KEY = "plugo:chunk-reload";

/** A rebuilt app (new `pnpm demo`) or a dropped mobile connection leaves old page code unloadable. */
const isStaleCode = (e: Error) => /ChunkLoadError|Loading chunk|Failed to fetch dynamically imported module|Connection closed/i.test(`${e.name} ${e.message}`);

/** Error state for every page. Users see a calm message (never infrastructure details); developers get the digest in the console. */
export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    console.error("page error", error.digest ?? error.message);
    if (!isStaleCode(error)) return;
    // Reload once to fetch the current code; the flag stops a reload loop if it keeps failing.
    try {
      if (sessionStorage.getItem(RELOAD_KEY)) return;
      sessionStorage.setItem(RELOAD_KEY, "1");
    } catch {
      return;
    }
    window.location.reload();
  }, [error]);

  useEffect(() => {
    // Any page that renders fine afterwards clears the flag.
    const t = setTimeout(() => {
      try {
        sessionStorage.removeItem(RELOAD_KEY);
      } catch {
        // Storage can be blocked (private mode); the reload guard is best-effort.
      }
    }, 10_000);
    return () => clearTimeout(t);
  }, []);

  function retry() {
    setRetrying(true);
    reset();
    // reset() only re-renders on the client; refetching the page covers a server render that failed.
    setTimeout(() => window.location.reload(), 300);
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-error/10 text-error">
        <TriangleAlert className="size-6" strokeWidth={1.75} />
      </span>
      <h1 className="mt-5 text-2xl font-semibold">This page didn&apos;t load</h1>
      <p className="mt-2 text-muted-foreground">Usually a weak connection is to blame. Your saved work is safe. Try again in a moment.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Button onClick={retry} disabled={retrying} className="bg-brand-gradient">
          <RotateCw strokeWidth={1.75} className={cn(retrying && "animate-spin")} /> {retrying ? "Retrying…" : "Try again"}
        </Button>
        <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
          Go home
        </Link>
      </div>
      {error.digest && <p className="mt-6 font-mono text-xs text-subtle">Ref {error.digest}</p>}
    </main>
  );
}
