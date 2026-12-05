"use client";

import Link from "next/link";
import { FooterLogo } from "@/components/footer-logo";
import { openCookiePreferences } from "@/lib/consent";

export function SiteFooter() {
  return (
    <footer className="border-t bg-card/40">
      <div className="mx-auto max-w-6xl px-4 py-10 text-sm text-muted-foreground sm:px-6">
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-3">
            {/* Hidden Developer trigger: 5 taps within 3 s. */}
            <FooterLogo />
            <p className="max-w-xs leading-relaxed">
              Peer-to-peer EV charging for scooters and cars across India. Direct UPI payments with zero middleman fees.
            </p>
          </div>

          <div className="space-y-2.5">
            <p className="font-semibold text-foreground">Platform &amp; Legal</p>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-2">
              <li>
                <Link href="/documentation" className="hover:text-foreground hover:underline underline-offset-4">
                  Documentation
                </Link>
              </li>
              <li>
                <Link href="/support" className="hover:text-foreground hover:underline underline-offset-4">
                  Help &amp; Support
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-foreground hover:underline underline-offset-4">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/terms-and-conditions" className="hover:text-foreground hover:underline underline-offset-4">
                  Terms &amp; Conditions
                </Link>
              </li>
              <li>
                <Link href="/refund-policy" className="hover:text-foreground hover:underline underline-offset-4">
                  Refund Policy
                </Link>
              </li>
              <li>
                <Link href="/cookies-policy" className="hover:text-foreground hover:underline underline-offset-4">
                  Cookies Policy
                </Link>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openCookiePreferences}
                  className="text-left hover:text-foreground hover:underline underline-offset-4"
                >
                  Cookie Preferences
                </button>
              </li>
            </ul>
          </div>

          <div className="space-y-2.5">
            <p className="font-semibold text-foreground">Business &amp; Support</p>
            <address className="not-italic space-y-1 leading-relaxed">
              <p className="text-foreground font-medium">Plugo EV Technologies</p>
              <p>100 Feet Road, HAL 2nd Stage, Indiranagar</p>
              <p>Bengaluru, Karnataka 560038, India</p>
              <p>
                Support:{" "}
                <a href="mailto:support@plugoev.in" className="text-primary hover:underline underline-offset-4">
                  support@plugoev.in
                </a>
              </p>
              <p>Helpline: +91 80 4123 8910 (Mon–Sat, 9 AM – 7 PM IST)</p>
            </address>
          </div>
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t pt-6 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>&copy; {new Date().getFullYear()} Plugo EV Technologies. All rights reserved.</p>
          <p>Compliant with India DPDP Act, 2023.</p>
        </div>
      </div>
    </footer>
  );
}
