import { getCookieConsent } from "@/lib/consent";

export type TrackingEventProps = Record<string, string | number | boolean | null | undefined>;

/**
 * Lightweight, consent-aware event tracking helper.
 * Optional analytics events only fire when the user has explicitly consented to analytics cookies.
 */
export function trackEvent(eventName: string, props?: TrackingEventProps): void {
  if (typeof window === "undefined") return;
  const consent = getCookieConsent();
  if (!consent?.analytics) return;

  if (process.env.NODE_ENV === "development") {
    console.debug("[Plugo Analytics]", eventName, props ?? {});
  }
}
