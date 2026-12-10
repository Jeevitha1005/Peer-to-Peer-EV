import type { Metadata, Viewport } from "next";
import { Inter, Outfit } from "next/font/google";
import { Providers } from "@/components/providers";
import { CookieConsent } from "@/components/cookie-consent";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const outfit = Outfit({
  variable: "--font-outfit",
  subsets: ["latin"],
});

const description = "Book a neighbour's EV charger for your scooter or car by the half hour, near you or in another city, and pay them directly with UPI.";

export const metadata: Metadata = {
  // Absolute URLs for the Open Graph image (the tunnel URL changes per demo, so this is the local default).
  metadataBase: new URL(process.env.APP_BASE_URL ?? "http://localhost:3000"),
  title: "Plugo — EV charging for scooters and cars",
  description,
  applicationName: "Plugo",
  openGraph: { type: "website", siteName: "Plugo", title: "Plugo — EV charging for scooters and cars", description, locale: "en_IN" },
  twitter: { card: "summary_large_image", title: "Plugo", description },
  appleWebApp: { capable: true, title: "Plugo", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#10b981" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0f14" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // next-themes sets the "dark" class on <html> before hydration.
    <html lang="en" className={`${inter.variable} ${outfit.variable} h-full antialiased`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col overflow-x-clip">
        <Providers>
          {children}
          <CookieConsent />
          <Toaster position="top-right" duration={4000} />
        </Providers>
      </body>
    </html>
  );
}
