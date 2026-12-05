import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";
import { SupportContent } from "@/components/support-content";

export const metadata: Metadata = {
  title: "Help & Support · Plugo",
  description: "FAQs, support ticket submission, and contact details for Plugo EV charging.",
};

export default function SupportPage() {
  return (
    <div className="flex min-h-full flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Help &amp; Support</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Find quick answers below or reach out to our Bengaluru support team.
        </p>
        <SupportContent />
      </main>
      <SiteFooter />
    </div>
  );
}
