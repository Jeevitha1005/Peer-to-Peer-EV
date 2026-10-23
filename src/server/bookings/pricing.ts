// Pure: no DB, no env. The server is the only authority on the amount; the browser imports this
// only to preview the price, and POST /api/bookings recomputes it.

/** amount = round_half_up(price_per_hour × minutes / 60), in integer paise (ARCHITECTURE §7.1). */
export function computeAmountPaise(pricePerHourPaise: number, durationMinutes: number): number {
  return Math.floor((pricePerHourPaise * durationMinutes + 30) / 60);
}
