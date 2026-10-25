import { ImageResponse } from "next/og";
import { BRAND, BrandIcon } from "@/lib/brand-mark";

// Link preview for WhatsApp, Telegram and others. Inherited by every route that doesn't define its own.
export const alt = "Plugo — book a neighbour's EV charger and pay them directly by UPI";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: 80,
        background: BRAND.dark,
        backgroundImage: `radial-gradient(circle at 85% 20%, ${BRAND.from}55, transparent 55%)`,
        color: "#ffffff",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 28 }}>
        <BrandIcon size={120} radius={28} />
        <div style={{ fontSize: 96, fontWeight: 700, letterSpacing: -2 }}>Plugo</div>
      </div>
      <div style={{ marginTop: 40, fontSize: 48, fontWeight: 600, lineHeight: 1.2, maxWidth: 960 }}>
        Charge your scooter or car at a neighbour&apos;s plug.
      </div>
      <div style={{ marginTop: 20, fontSize: 32, color: "#cbd5e1" }}>Book by the half hour · pay the owner directly by UPI</div>
    </div>,
    size,
  );
}
