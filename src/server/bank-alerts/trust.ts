// Who sent an alert, and can we believe it? (ARCHITECTURE §8.3 "Trust"). Pure functions.

export type TrustName = "BANK_DIRECT" | "BANK_FORWARDED" | "PROVIDER_FORWARDED" | "UNTRUSTED";

export function domainOf(address: string | null | undefined): string | null {
  const at = address?.lastIndexOf("@") ?? -1;
  return address && at >= 0 ? address.slice(at + 1).toLowerCase() : null;
}

/**
 * "you+provider@gmail.com" and "you@gmail.com" are the same inbox. Safe for provider binding: an account at
 * a +alias can only be created by whoever reads that inbox (the OTP goes there).
 */
export function inboxKey(address: string): string {
  const lower = address.trim().toLowerCase();
  const at = lower.lastIndexOf("@");
  if (at < 0) return lower;
  return `${lower.slice(0, at).split("+")[0]}${lower.slice(at)}`;
}

export function sameInbox(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && inboxKey(a) === inboxKey(b));
}

/** X-Forwarded-For lists addresses ("provider@gmail.com project@gmail.com"); true if any is the provider's inbox. */
export function forwardedForIncludes(forwardedFor: string | null, providerEmail: string): boolean {
  return (forwardedFor ?? "").split(/[\s,]+/).some((addr) => sameInbox(addr.replace(/^<|>$/g, ""), providerEmail));
}

/** alerts.hdfcbank.net is trusted when hdfcbank.net is listed (a listed domain or its subdomain). */
export function isBankDomain(fromDomain: string | null, bankDomains: string[]): boolean {
  if (!fromDomain) return false;
  return bankDomains.some((d) => fromDomain === d || fromDomain.endsWith(`.${d}`));
}

/**
 * Gmail prepends its own Authentication-Results header, so only the topmost one counts —
 * a sender could add a fake "mx.google.com; dmarc=pass" lower down.
 */
export function dmarcPassed(topAuthResults: string | null): boolean {
  return Boolean(topAuthResults && /mx\.google\.com/i.test(topAuthResults) && /\bdmarc=pass\b/i.test(topAuthResults));
}

export function computeTrust(i: {
  dmarcPass: boolean;
  fromDomain: string | null;
  fromIsProvider: boolean;
  forwardedFor: string | null;
  bankDomains: string[];
}): TrustName {
  if (i.dmarcPass && isBankDomain(i.fromDomain, i.bankDomains)) return i.forwardedFor ? "BANK_FORWARDED" : "BANK_DIRECT";
  if (i.dmarcPass && i.fromIsProvider) return "PROVIDER_FORWARDED";
  return "UNTRUSTED";
}
