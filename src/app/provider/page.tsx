import { ArrowRight, MapPinPlus, UserRound } from "lucide-react";
import Link from "next/link";

const CARDS = [
  { href: "/provider/listings", icon: MapPinPlus, title: "Your listings", body: "Add a charger, set hours and price, and switch listings on or off." },
  { href: "/provider/profile", icon: UserRound, title: "Profile & UPI ID", body: "Drivers pay this UPI ID directly. Keep it up to date." },
];

export default function ProviderHomePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Dashboard</h1>
      <p className="mt-2 text-muted-foreground">Payments to check and upcoming bookings will show up here.</p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        {CARDS.map(({ href, icon: Icon, title, body }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-xl border bg-card p-6 transition duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-foreground/5"
          >
            <span className="grid size-11 place-items-center rounded-lg bg-accent text-accent-foreground">
              <Icon className="size-5" strokeWidth={1.75} />
            </span>
            <h2 className="mt-4 flex items-center gap-1.5 text-lg font-semibold">
              {title}
              <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" strokeWidth={1.75} />
            </h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{body}</p>
          </Link>
        ))}
      </div>
    </main>
  );
}
