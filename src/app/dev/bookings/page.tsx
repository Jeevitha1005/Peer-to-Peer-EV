import type { Metadata } from "next";
import { DevTablePage } from "@/components/dev/dev-table";

export const metadata: Metadata = { title: "Bookings · Plugo dev", description: "Latest bookings (developer console)." };

export default function DevBookingsPage() {
  return <DevTablePage table="bookings" />;
}
