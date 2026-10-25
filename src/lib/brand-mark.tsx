// The Plugo mark for generated images (next/og): a white plug-with-bolt on the brand gradient.
// Paths are lucide's "plug-zap" (24×24, stroke-based), the same icon family as the UI.

export const BRAND = { from: "#10b981", to: "#059669", background: "#fafaf9", dark: "#0b0f14" } as const;

export const PLUG_PATHS = [
  "M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z",
  "m2 22 3-3",
  "M7.5 13.5 10 11",
  "M10.5 16.5 13 14",
  "m18 3-4 4h6l-4 4",
];

/** Square app icon. `radius` 0 = full-bleed (safe for Android "maskable"); the glyph stays inside the safe zone. */
export function BrandIcon({ size, radius = 0 }: { size: number; radius?: number }) {
  const glyph = Math.round(size * 0.52);
  return (
    <div
      style={{
        width: size,
        height: size,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius,
        backgroundImage: `linear-gradient(135deg, ${BRAND.from}, ${BRAND.to})`,
      }}
    >
      <svg width={glyph} height={glyph} viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        {PLUG_PATHS.map((d) => (
          <path key={d} d={d} />
        ))}
      </svg>
    </div>
  );
}
