const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

const inrWhole = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

/** Money is integer paise everywhere; this is the only place it becomes rupees. */
export function formatINR(paise: number): string {
  return inr.format(paise / 100);
}

/** "₹180" for whole rupees, "₹180.50" otherwise — for buttons, pins and price tags. */
export function formatINRShort(paise: number): string {
  return paise % 100 === 0 ? inrWhole.format(paise / 100) : inr.format(paise / 100);
}
