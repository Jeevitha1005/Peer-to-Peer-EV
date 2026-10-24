/** Public coordinates are snapped to a 0.005° grid (~500 m) so the exact pin stays private until CONFIRMED. */
export const APPROX_GRID_DEG = 0.005;

export function approxCoord(value: number): number {
  return Number((Math.round(value / APPROX_GRID_DEG) * APPROX_GRID_DEG).toFixed(3));
}

/** The full postal address: building, street & area, landmark, city, state and pincode. */
export function formatAddress(a: {
  buildingName?: string | null;
  addressLine: string;
  landmark?: string | null;
  city: string;
  state?: string | null;
  pincode: string;
}): string {
  return [a.buildingName, a.addressLine, a.landmark, a.city, [a.state, a.pincode].filter(Boolean).join(" ")].filter(Boolean).join(", ");
}

export const formatCoords = (lat: number, lng: number) => `${lat.toFixed(6)}, ${lng.toFixed(6)}`;

/** Turn-by-turn directions in whatever maps app the phone has (a plain link, no API key). */
export const directionsUrl = (lat: number, lng: number) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
