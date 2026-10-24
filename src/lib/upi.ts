/** upi://pay link (ARCHITECTURE §8.1). Used for the QR code and the "Pay with UPI app" button. */
export function upiPayLink(p: { vpa: string; name: string; amountPaise: number; reference: string }): string {
  const am = (p.amountPaise / 100).toFixed(2);
  return `upi://pay?pa=${p.vpa}&pn=${encodeURIComponent(p.name)}&am=${am}&cu=INR&tn=${encodeURIComponent(p.reference)}`;
}

export const UTR_REGEX = /^[0-9]{12}$/;
