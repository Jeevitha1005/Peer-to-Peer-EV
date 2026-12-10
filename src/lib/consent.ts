export type CookieConsentState = {
  essential: true;
  preferences: boolean;
  analytics: boolean;
  updatedAt: string;
};

export const CONSENT_STORAGE_KEY = "plugo_cookie_consent";
export const OPEN_COOKIE_PREFERENCES_EVENT = "plugo:open-cookie-preferences";

export function getCookieConsent(): CookieConsentState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CookieConsentState>;
    if (typeof parsed.preferences !== "boolean" || typeof parsed.analytics !== "boolean") {
      return null;
    }
    return {
      essential: true,
      preferences: parsed.preferences,
      analytics: parsed.analytics,
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function setCookieConsent(consent: Omit<CookieConsentState, "essential" | "updatedAt">): CookieConsentState {
  const next: CookieConsentState = {
    essential: true,
    preferences: consent.preferences,
    analytics: consent.analytics,
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CONSENT_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }
  return next;
}

export function openCookiePreferences() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OPEN_COOKIE_PREFERENCES_EVENT));
  }
}
