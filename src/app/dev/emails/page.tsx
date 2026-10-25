import type { Metadata } from "next";
import { DevTablePage } from "@/components/dev/dev-table";

export const metadata: Metadata = { title: "Email log · Plugo dev", description: "Email outbox log (developer console)." };

export default function DevEmailsPage() {
  return <DevTablePage table="emails" />;
}
