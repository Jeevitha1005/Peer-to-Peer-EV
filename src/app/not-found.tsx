import { MapPinOff } from "lucide-react";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export default function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center px-4 py-16 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-accent text-accent-foreground">
          <MapPinOff className="size-6" strokeWidth={1.75} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold">We couldn&apos;t find that page</h1>
        <p className="mt-2 text-muted-foreground">The link may be old, or the charger or booking was removed.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <Link href="/search" className={cn(buttonVariants(), "bg-brand-gradient")}>
            Find a charger
          </Link>
          <Link href="/" className={cn(buttonVariants({ variant: "outline" }))}>
            Go home
          </Link>
        </div>
      </main>
    </>
  );
}
