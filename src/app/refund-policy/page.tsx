import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Refund Policy · Plugo",
  description: "Cancellation windows, failed charging sessions, and UPI refund timelines on Plugo.",
};

export default function RefundPolicyPage() {
  return (
    <div className="flex min-h-full flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Refund Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last Updated: November 1, 2026</p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-foreground/90 sm:text-base">
          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">1. Direct UPI Payments</h2>
            <p>
              On Plugo, drivers pay the charger provider&apos;s UPI ID directly with zero platform commission. Because Plugo does not hold funds in escrow, refunds for eligible cancellations or failed sessions are coordinated directly with the Provider and tracked through our dispute resolution workflow.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">2. Cancellation Windows</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              <li><strong className="text-foreground">Before Payment Verification:</strong> Bookings not paid within the 15-minute payment window expire automatically with no charge.</li>
              <li><strong className="text-foreground">Confirmed Bookings:</strong> Drivers may cancel a confirmed booking prior to the slot start time from their bookings dashboard. Providers are expected to refund 100% of the UPI amount for cancellations made at least 30 minutes before the slot starts.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">3. Failed Charging Sessions &amp; Disputes</h2>
            <p>
              If a charger is unavailable, malfunctioning, or the Provider does not acknowledge a valid UPI payment, drivers can file a report directly from the booking page. Our support team reviews reports within 24 hours and coordinates resolution. Repeated unresolved reports result in listing suspension.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">4. Refund Timelines</h2>
            <p>
              Approved UPI refunds are typically settled within <strong>2 to 5 business days</strong> directly to the driver&apos;s original UPI account. For assistance with any payment dispute, email{" "}
              <a href="mailto:support@plugoev.in" className="font-medium text-primary underline underline-offset-4">
                support@plugoev.in
              </a>{" "}
              with your booking reference (e.g., PLG-XXXXXX) and 12-digit UTR.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
