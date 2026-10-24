import type { Metadata } from "next";
import { DevTablePage } from "@/components/dev/dev-table";

export const metadata: Metadata = { title: "Email log · Plugo dev" };

export default function DevEmailsPage() {
  return <DevTablePage table="emails" />;
}
