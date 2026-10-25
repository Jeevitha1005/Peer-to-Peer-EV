import { CalendarCheck, MapPinned, PlugZap } from "lucide-react";
import { CountUp } from "@/components/provider/count-up";
import { getLandingStats } from "@/server/listings/search";

/** Live counters from the database (complete live listings, their cities, paid bookings). Counts up once. */
export async function LandingStats() {
  const s = await getLandingStats();
  const stats = [
    { icon: PlugZap, value: s.listings, label: s.listings === 1 ? "charger live" : "chargers live" },
    { icon: MapPinned, value: s.cities, label: s.cities === 1 ? "city" : "cities" },
    { icon: CalendarCheck, value: s.bookings, label: s.bookings === 1 ? "paid booking" : "paid bookings" },
  ];
  return (
    <section aria-label="Plugo in numbers" className="border-t">
      <dl className="mx-auto grid max-w-6xl grid-cols-3 gap-3 px-4 py-8 sm:px-6">
        {stats.map(({ icon: Icon, value, label }) => (
          // dt comes before dd in the DOM (valid <dl>); CSS order shows the number above its label.
          <div key={label} className="flex flex-col items-center rounded-xl border bg-card p-4 text-center shadow-sm sm:p-5">
            <Icon className="order-1 size-5 text-primary" strokeWidth={1.75} aria-hidden />
            <dt className="order-3 text-xs text-muted-foreground sm:text-sm">{label}</dt>
            <dd className="order-2 mt-2 font-heading text-2xl font-semibold tabular-nums sm:text-3xl">
              <CountUp value={value} />
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function LandingStatsSkeleton() {
  return (
    <section aria-busy="true" aria-label="Loading numbers" className="border-t">
      <div className="mx-auto grid max-w-6xl grid-cols-3 gap-3 px-4 py-8 sm:px-6">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="h-[116px] animate-shimmer rounded-xl border bg-muted sm:h-[128px]" />
        ))}
      </div>
    </section>
  );
}
