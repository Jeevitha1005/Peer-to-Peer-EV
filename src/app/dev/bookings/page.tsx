import type { Metadata } from "next";
import { DevTablePage } from "@/components/dev/dev-table";

export const metadata: Metadata = { title: "Bookings · Jeev dev" };

export default function DevBookingsPage() {
  return <DevTablePage table="bookings" />;
}
