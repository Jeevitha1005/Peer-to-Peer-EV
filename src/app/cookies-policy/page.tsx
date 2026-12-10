import type { Metadata } from "next";
import { SiteHeader } from "@/components/site-header";
import { SiteFooter } from "@/components/site-footer";

export const metadata: Metadata = {
  title: "Cookies Policy · Plugo",
  description: "How Plugo uses essential, preference, and analytics cookies and how you can manage consent.",
};

export default function CookiesPolicyPage() {
  return (
    <div className="flex min-h-full flex-col">
      <SiteHeader />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-12 sm:px-6">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Cookies Policy</h1>
        <p className="mt-2 text-sm text-muted-foreground">Last Updated: November 1, 2026</p>

        <div className="mt-8 space-y-8 text-sm leading-relaxed text-foreground/90 sm:text-base">
          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">1. What Are Cookies?</h2>
            <p>
              Cookies and local browser storage are small files stored on your device to keep you signed in, remember your preferences, and help us improve the Plugo platform.
            </p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">2. Categories of Cookies We Use</h2>
            <ul className="list-disc space-y-2 pl-5 text-muted-foreground">
              <li>
                <strong className="text-foreground">Essential Cookies (Always Active):</strong> Necessary for core functionality such as OTP authentication sessions (<code>plugo_session</code>), CSRF protection, and booking state integrity.
              </li>
              <li>
                <strong className="text-foreground">Preference Cookies (Optional):</strong> Remember your chosen light/dark theme, default vehicle type (Scooter or Car), and search radius.
              </li>
              <li>
                <strong className="text-foreground">Analytics Cookies (Optional):</strong> Lightweight event tracking to understand which charger filters and booking flows are most helpful. These only run when you explicitly opt in.
              </li>
            </ul>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold text-foreground">3. Managing Your Consent</h2>
            <p>
              You can choose <strong>Accept All</strong>, <strong>Essential Only</strong>, or <strong>Manage Preferences</strong> on our cookie banner at any time. You can also reopen your preferences anytime by clicking <strong>Cookie Preferences</strong> in the website footer.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
