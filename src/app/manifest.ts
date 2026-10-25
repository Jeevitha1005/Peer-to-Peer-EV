import type { MetadataRoute } from "next";
import { BRAND } from "@/lib/brand-mark";

/** Android "Add to Home screen": name, icon and theme colour. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Plugo — EV charging for scooters and cars",
    short_name: "Plugo",
    description: "Book a neighbour's EV charger by the half hour and pay them directly with UPI.",
    start_url: "/search",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: BRAND.background,
    theme_color: BRAND.from,
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
