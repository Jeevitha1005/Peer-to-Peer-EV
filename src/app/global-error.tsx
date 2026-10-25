"use client";

import "./globals.css";
import { RotateCw, TriangleAlert } from "lucide-react";
import { useEffect } from "react";

/**
 * Last-resort error screen when even the root layout fails. It replaces <html>, so it can't rely on the
 * layout's fonts or providers. Friendly copy only: no stack traces, no infrastructure names.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    console.error("global error", error.digest ?? error.message);
  }, [error]);

  return (
    <html lang="en">
      <body className="flex min-h-screen flex-col bg-background font-sans text-foreground antialiased">
        <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
          <span className="grid size-14 place-items-center rounded-full bg-error/10 text-error">
            <TriangleAlert className="size-6" strokeWidth={1.75} />
          </span>
          <h1 className="mt-5 text-2xl font-semibold">Plugo hit a snag</h1>
          <p className="mt-2 text-muted-foreground">Something went wrong while loading. Your bookings and payments are safe. Please try again.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                reset();
                window.location.reload();
              }}
              className="bg-brand-gradient inline-flex h-11 items-center gap-2 rounded-lg px-5 text-sm font-medium text-primary-foreground"
            >
              <RotateCw className="size-4" strokeWidth={1.75} /> Try again
            </button>
            {/* A plain <a>: the router may be the thing that failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- full reload on purpose */}
            <a href="/" className="inline-flex h-11 items-center rounded-lg border px-5 text-sm font-medium">
              Go home
            </a>
          </div>
          {error.digest && <p className="mt-6 font-mono text-xs text-subtle">Ref {error.digest}</p>}
        </main>
      </body>
    </html>
  );
}
