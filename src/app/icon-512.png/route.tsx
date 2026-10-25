import { ImageResponse } from "next/og";
import { BrandIcon } from "@/lib/brand-mark";

// Android splash/maskable icon for manifest.ts (full-bleed; the glyph sits inside the maskable safe zone).
export function GET() {
  return new ImageResponse(<BrandIcon size={512} />, { width: 512, height: 512 });
}
