import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Documentation · Plugo",
  description: "Step-by-step guide for EV drivers booking slots and charger providers hosting chargers on Plugo.",
};

export default function DocumentationPage() {
  return (
    <div className="flex min-h-full flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Platform Documentation</h1>
        <p className="mt-2 text-sm text-muted-foreground">Everything you need to know about booking EV chargers or hosting your own charger on Plugo.</p>

        <div className="mt-8 space-y-10 text-sm leading-relaxed text-foreground/90 sm:text-base">
          <section className="space-y-3">
            <h2 className="text-2xl font-semibold text-foreground">For EV Drivers: How to Book a Charger</h2>
            <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
              <li>
                <strong className="text-foreground">Choose Your Vehicle:</strong> Visit the{" "}
                <Link href="/search" className="text-primary underline underline-offset-4">Find a charger</Link>{" "}
                page and select <strong>Scooter</strong> or <strong>Car</strong>. Plugo automatically filters out incompatible sockets.
              </li>
              <li>
                <strong className="text-foreground">Search Nearby or Another City:</strong> Allow GPS location or type any city, area, or landmark to view available chargers on the interactive map.
              </li>
              <li>
                <strong className="text-foreground">Pick a Time Slot:</strong> Open a listing, select your date, start time, and duration. The server calculates the exact price in INR.
              </li>
              <li>
                <strong className="text-foreground">Pay Directly via UPI:</strong> Scan the provider&apos;s UPI QR code (or copy their UPI ID), complete the payment in your UPI app, and enter the <strong>12-digit UTR</strong> number.
              </li>
              <li>
                <strong className="text-foreground">Get Confirmed &amp; Navigate:</strong> Once verified (automatically via bank alert email or manually by the provider), the exact address and navigation link unlock.
              </li>
            </ol>
          </section>

          <section className="space-y-3">
            <h2 className="text-2xl font-semibold text-foreground">For Charger Providers: How to Host &amp; Manage</h2>
            <ol className="list-decimal space-y-2 pl-5 text-muted-foreground">
              <li>
                <strong className="text-foreground">Sign In as a Provider:</strong> Log in via email OTP on the{" "}
                <Link href="/login?as=provider" className="text-primary underline underline-offset-4">Charging Provider</Link>{" "}
                tab and add your UPI ID in your profile.
              </li>
              <li>
                <strong className="text-foreground">Create a Listing:</strong> Enter your socket counts (car sockets / scooter points), total capacity in Watts, hourly rate (₹3–₹10/h), opening hours, exact map pin, and upload photos of both the building and charger.
              </li>
              <li>
                <strong className="text-foreground">Verify Payments:</strong> Incoming bookings appear under <strong>Payments to check</strong> on your dashboard. Click <strong>Payment received</strong> to confirm, or enable automatic bank-email matching.
              </li>
            </ol>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
