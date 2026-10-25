import { ImageResponse } from "next/og";
import { BrandIcon } from "@/lib/brand-mark";

// Android home-screen icon for manifest.ts (a stable URL, unlike hashed metadata icons).
export function GET() {
  return new ImageResponse(<BrandIcon size={192} />, { width: 192, height: 192 });
}
