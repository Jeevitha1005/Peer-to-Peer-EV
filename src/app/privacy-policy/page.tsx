import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Privacy Policy · Plugo",
  description: "How Plugo collects, uses, and protects your personal data under India's DPDP Act, 2023.",
};

export default function PrivacyPolicyPage() {
  return (
    <div className="flex min-h-full flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Privacy Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Effective Date: November 1, 2026 · Aligned with India&apos;s Digital Personal Data Protection (DPDP) Act, 2023</p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-foreground/90 sm:text-base">
          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">1. Who We Are</h2>
            <p>
              Plugo EV Technologies (&ldquo;Plugo&rdquo;, &ldquo;we&rdquo;, &ldquo;us&rdquo;) operates a peer-to-peer electric vehicle (EV) charging marketplace connecting EV drivers with local charger hosts across India. Our registered office is located at 100 Feet Road, HAL 2nd Stage, Indiranagar, Bengaluru, Karnataka 560038, India.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">2. Personal Data We Collect</h2>
            <p>We follow strict data minimization and collect only what is necessary to provide EV charging bookings:</p>
            <ul className="list-disc space-y-1.5 pl-5 text-muted-foreground">
              <li><strong className="text-foreground">Account Information:</strong> Email address (for OTP login), full name, and city.</li>
              <li><strong className="text-foreground">Provider Information:</strong> UPI VPA, payee name, charger specifications, building/street address, and verification photos.</li>
              <li><strong className="text-foreground">Location Data:</strong> Approximate coordinates when searching for nearby chargers. Exact charger addresses are shared with drivers only after payment verification.</li>
              <li><strong className="text-foreground">Booking &amp; Payment References:</strong> Slot timestamps, 12-digit UPI UTR numbers, and booking status logs.</li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">3. Purpose &amp; Lawful Basis (DPDP Act, 2023)</h2>
            <p>
              We process your personal data solely for legitimate purposes with your explicit consent: authenticating sessions, matching drivers with compatible chargers, verifying direct UPI payments, and preventing double bookings or fraudulent claims.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">4. Data Retention &amp; Security</h2>
            <p>
              We retain account and booking records only as long as your account is active or as required for dispute resolution and legal compliance. All database connections are encrypted, and sensitive OTP codes and action tokens are scrubbed immediately after use.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">5. Your Rights &amp; Data Deletion Requests</h2>
            <p>
              Under the DPDP Act, 2023, you have the right to access, correct, or request erasure of your personal data, as well as withdraw consent for optional cookies. To submit a data deletion or grievance request, contact our Data Protection Officer at{" "}
              <a href="mailto:support@plugoev.in" className="font-medium text-primary underline underline-offset-4">
                support@plugoev.in
              </a>{" "}
              or call +91 80 4123 8910.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
