import type { Metadata } from "next";
import { DevTablePage } from "@/components/dev/dev-table";

export const metadata: Metadata = { title: "Bookings · Plugo dev" };

export default function DevBookingsPage() {
  return <DevTablePage table="bookings" />;
}
