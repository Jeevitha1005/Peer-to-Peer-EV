/** Public coordinates are snapped to a 0.005° grid (~500 m) so the exact pin stays private until CONFIRMED. */
export const APPROX_GRID_DEG = 0.005;

export function approxCoord(value: number): number {
  return Number((Math.round(value / APPROX_GRID_DEG) * APPROX_GRID_DEG).toFixed(3));
}
