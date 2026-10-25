import type { Metadata } from "next";
import { ProviderBookings } from "@/components/provider/provider-bookings";

export const metadata: Metadata = { title: "Bookings · Plugo", description: "Every booking on your chargers, filtered by status." };

export default function ProviderBookingsPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Bookings</h1>
      <p className="mt-1.5 text-muted-foreground">Every booking on your listings. Filter by status.</p>
      <ProviderBookings />
    </main>
  );
}
