const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

/** Money is integer paise everywhere; this is the only place it becomes rupees. */
export function formatINR(paise: number): string {
  return inr.format(paise / 100);
}
