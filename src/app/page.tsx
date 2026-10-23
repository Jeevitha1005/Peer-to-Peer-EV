import Link from "next/link";
import { ArrowRight, BadgeCheck, CalendarClock, IndianRupee, MapPin, PlugZap, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/logo";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const steps = [
  {
    icon: MapPin,
    title: "Find a charger nearby",
    body: "Open the map and see homes, shops and offices sharing their EV plug or parking spot.",
  },
  {
    icon: CalendarClock,
    title: "Book a slot",
    body: "Pick a start time and how long you need, in 30-minute steps. The price updates as you choose.",
  },
  {
    icon: IndianRupee,
    title: "Pay the owner by UPI",
    body: "Scan the QR or tap the UPI button, then enter the 12-digit UTR from your payment app.",
  },
  {
    icon: BadgeCheck,
    title: "Get confirmed",
    body: "Your booking is confirmed once the payment is verified. You'll get the exact address by email.",
  },
];

const cta = "h-12 rounded-lg px-6 text-base active:scale-[0.97] transition-transform duration-150";

export default function Home() {
  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/75 backdrop-blur-xl">
        <nav className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link href="/" aria-label="Jeev home">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/search" className={cn(buttonVariants({ variant: "ghost" }), "hidden h-10 px-4 sm:inline-flex")}>
              Find a charger
            </Link>
            <Link href="/login" className={cn(buttonVariants({ variant: "outline" }), "h-10 px-4")}>
              Log in
            </Link>
          </div>
        </nav>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="bg-brand-gradient pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[900px] -translate-x-1/2 rounded-full opacity-15 blur-3xl dark:opacity-20"
          />
          <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 pt-16 pb-20 sm:px-6 md:grid-cols-[1.1fr_0.9fr] md:pt-24 md:pb-28">
            <div>
              <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-accent px-3 py-1 text-sm font-medium text-accent-foreground">
                <PlugZap className="size-4" strokeWidth={1.75} />
                Peer-to-peer EV charging
              </span>
              <h1 className="mt-6 text-4xl leading-[1.08] font-semibold sm:text-5xl md:text-6xl">
                Charge at a neighbour&apos;s plug.{" "}
                <span className="bg-brand-gradient bg-clip-text text-transparent">Pay them directly.</span>
              </h1>
              <p className="mt-5 max-w-xl text-lg text-muted-foreground">
                Jeev helps EV drivers book chargers and parking spots shared by people nearby, by the half hour. You pay the owner&apos;s UPI ID directly, with no middleman and no commission.
              </p>
              <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                <Link href="/search" className={cn(buttonVariants(), "bg-brand-gradient shadow-lg shadow-primary/25 hover:opacity-95", cta)}>
                  Find a charger near you
                  <ArrowRight className="size-4.5" strokeWidth={1.75} />
                </Link>
                <Link href="/login?as=provider" className={cn(buttonVariants({ variant: "outline" }), cta)}>
                  List your charger
                </Link>
              </div>
            </div>

            {/* Booking preview */}
            <div className="relative mx-auto w-full max-w-sm">
              <div className="rounded-xl border bg-card p-5 shadow-xl shadow-foreground/5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="font-heading text-lg font-semibold">Green Villa Home Charger</p>
                    <p className="mt-0.5 flex items-center gap-1 text-sm text-muted-foreground">
                      <MapPin className="size-3.5" strokeWidth={1.75} /> 1.2 km away · Type 2 · 7.4 kW
                    </p>
                  </div>
                  <span className="rounded-full bg-accent px-2.5 py-1 text-sm font-semibold text-accent-foreground">₹120/h</span>
                </div>
                <p className="mt-5 text-xs font-medium tracking-wide text-subtle uppercase">Today</p>
                <div className="mt-2 grid grid-cols-4 gap-2 text-sm">
                  {["14:00", "14:30", "15:00", "15:30", "16:00", "16:30", "17:00", "17:30"].map((t, i) => (
                    <span
                      key={t}
                      className={cn(
                        "rounded-lg border py-2 text-center tabular-nums",
                        i >= 1 && i <= 3 && "border-primary bg-primary text-primary-foreground",
                        i === 6 && "text-subtle line-through",
                      )}
                    >
                      {t}
                    </span>
                  ))}
                </div>
                <div className="bg-brand-gradient mt-5 flex h-11 items-center justify-center rounded-lg font-medium text-primary-foreground">
                  Book for ₹180
                </div>
              </div>
              <div className="absolute -bottom-5 -left-4 flex items-center gap-2 rounded-xl border bg-card px-4 py-3 text-sm shadow-lg sm:-left-8">
                <ShieldCheck className="size-5 text-success" strokeWidth={1.75} />
                <span>
                  <span className="font-medium">Payment verified</span>
                  <span className="block text-xs text-muted-foreground">UTR matched with the bank email</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="how-it-works" className="border-t bg-card/50">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
            <h2 className="text-3xl font-semibold sm:text-4xl">How it works</h2>
            <p className="mt-3 max-w-xl text-muted-foreground">Four steps from &ldquo;battery low&rdquo; to plugged in.</p>
            <ol className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {steps.map(({ icon: Icon, title, body }, i) => (
                <li
                  key={title}
                  className="rounded-xl border bg-card p-6 transition duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-foreground/5"
                >
                  <div className="flex items-center justify-between">
                    <span className="grid size-11 place-items-center rounded-lg bg-accent text-accent-foreground">
                      <Icon className="size-5" strokeWidth={1.75} />
                    </span>
                    <span className="font-heading text-sm font-semibold text-subtle">0{i + 1}</span>
                  </div>
                  <h3 className="mt-5 text-lg font-semibold">{title}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Providers */}
        <section className="mx-auto max-w-6xl px-4 py-20 sm:px-6">
          <div className="bg-brand-gradient flex flex-col items-start gap-6 rounded-xl p-8 text-primary-foreground sm:p-12 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <h2 className="text-3xl font-semibold">Have a charger or a parking spot?</h2>
              <p className="mt-3 text-primary-foreground/85">
                List it for free in a few minutes. Drivers pay straight to your UPI ID, and you can confirm each payment with one click or let Jeev check your bank emails.
              </p>
            </div>
            <Link
              href="/login?as=provider"
              className={cn(buttonVariants({ variant: "secondary" }), "shrink-0 bg-card text-foreground hover:bg-card/90", cta)}
            >
              Become a Charging Provider
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-6">
          {/* The footer logo becomes the hidden Developer trigger in Phase 3 (5 taps within 3 s). */}
          <span id="footer-logo" className="w-fit select-none">
            <Logo className="text-foreground" />
          </span>
          <p>Jeev · A college mini project. Pay providers directly by UPI.</p>
        </div>
      </footer>
    </div>
  );
}
