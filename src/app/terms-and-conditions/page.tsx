import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Terms & Conditions · Plugo",
  description: "Terms of use for peer-to-peer EV charger hosts and drivers on Plugo.",
};

export default function TermsAndConditionsPage() {
  return (
    <div className="flex min-h-full flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Terms &amp; Conditions</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last Updated: November 1, 2026</p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-foreground/90 sm:text-base">
          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">1. Platform Role</h2>
            <p>
              Plugo EV Technologies provides a peer-to-peer marketplace that enables private charger owners (&ldquo;Providers&rdquo;) to list EV charging points and EV owners (&ldquo;Drivers&rdquo;) to reserve time slots. Plugo is not an electricity utility or payment intermediary; payments are made directly between Driver and Provider via UPI.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">2. Charger Provider Responsibilities</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              <li>Maintain safe, properly grounded electrical sockets (15A, Type 2, CCS2, Bharat AC-001, or CHAdeMO) with accurate wattage ratings.</li>
              <li>Provide truthful location details, clear access instructions, and genuine photos of the building and charger.</li>
              <li>Verify incoming UPI payments promptly and honor confirmed time slots.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">3. EV Driver Responsibilities</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              <li>Select the correct vehicle type (Scooter or Car) and verify connector compatibility before booking.</li>
              <li>Pay the exact server-computed amount to the Provider&apos;s UPI ID and submit a valid 12-digit UTR. Submitting fabricated UTRs results in booking expiry and account suspension.</li>
              <li>Vacate the charging bay promptly at the end of the booked slot.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">4. Hardware &amp; Electrical Liability Disclaimer</h2>
            <p>
              Plugo does not inspect, own, or maintain third-party charging hardware. While we require safety disclosures and support user reporting, Plugo is not liable for electrical faults, vehicle battery damage, power outages, or property incidents occurring at a Provider&apos;s premises.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">5. Governing Law &amp; Jurisdiction</h2>
            <p>
              These Terms are governed by the laws of India. Any disputes arising out of or in connection with Plugo shall be subject to the exclusive jurisdiction of the courts in Bengaluru, Karnataka, India.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
