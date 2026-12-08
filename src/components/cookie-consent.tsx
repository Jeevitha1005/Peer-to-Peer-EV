"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  getCookieConsent,
  OPEN_COOKIE_PREFERENCES_EVENT,
  setCookieConsent,
} from "@/lib/consent";

export function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const [managing, setManaging] = useState(false);
  const [preferences, setPreferences] = useState(true);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    queueMicrotask(() => {
      const existing = getCookieConsent();
      if (!existing) {
        setVisible(true);
      } else {
        setPreferences(existing.preferences);
        setAnalytics(existing.analytics);
      }
    });

    const handleOpen = () => {
      const current = getCookieConsent();
      if (current) {
        setPreferences(current.preferences);
        setAnalytics(current.analytics);
      }
      setVisible(true);
      setManaging(true);
    };

    window.addEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpen);
    return () => window.removeEventListener(OPEN_COOKIE_PREFERENCES_EVENT, handleOpen);
  }, []);

  useEffect(() => {
    if (!managing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setManaging(false);
        if (getCookieConsent()) setVisible(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [managing]);

  if (!visible) return null;

  function acceptAll() {
    setCookieConsent({ preferences: true, analytics: true });
    setPreferences(true);
    setAnalytics(true);
    setManaging(false);
    setVisible(false);
  }

  function essentialOnly() {
    setCookieConsent({ preferences: false, analytics: false });
    setPreferences(false);
    setAnalytics(false);
    setManaging(false);
    setVisible(false);
  }

  function savePreferences() {
    setCookieConsent({ preferences, analytics });
    setManaging(false);
    setVisible(false);
  }

  return (
    <div
      role="region"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-0 z-50 border-t bg-card/95 p-4 shadow-2xl backdrop-blur-md sm:p-5"
    >
      <div className="mx-auto max-w-6xl">
        {!managing ? (
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl text-sm text-foreground">
              <p className="font-semibold">We value your privacy</p>
              <p className="mt-1 text-muted-foreground">
                Plugo uses essential cookies to keep you signed in and process bookings securely. With your permission, we also use preference and analytics cookies to improve charger discovery. Read our{" "}
                <Link href="/cookies-policy" className="font-medium text-primary underline underline-offset-4 hover:opacity-90">
                  Cookies Policy
                </Link>
                .
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="button" variant="outline" onClick={() => setManaging(true)} className="h-10 px-4">
                Manage Preferences
              </Button>
              <Button type="button" variant="secondary" onClick={essentialOnly} className="h-10 px-4">
                Essential Only
              </Button>
              <Button type="button" onClick={acceptAll} className="bg-brand-gradient h-10 px-4 text-primary-foreground hover:opacity-95">
                Accept All
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-foreground">Cookie Preferences</h2>
              <button
                type="button"
                onClick={() => {
                  setManaging(false);
                  if (getCookieConsent()) setVisible(false);
                }}
                aria-label="Close cookie preferences"
                className="rounded-md px-2.5 py-1 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                Close
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border bg-background p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">Essential Cookies</span>
                  <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">Always Active</span>
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Required for authentication, session security, and booking state.
                </p>
              </div>

              <label className="flex cursor-pointer flex-col justify-between rounded-lg border bg-background p-3.5 hover:border-primary/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">Preference Cookies</span>
                  <input
                    type="checkbox"
                    checked={preferences}
                    onChange={(e) => setPreferences(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Remembers your theme, vehicle type, and recent search radius.
                </p>
              </label>

              <label className="flex cursor-pointer flex-col justify-between rounded-lg border bg-background p-3.5 hover:border-primary/50">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">Analytics Cookies</span>
                  <input
                    type="checkbox"
                    checked={analytics}
                    onChange={(e) => setAnalytics(e.target.checked)}
                    className="size-4 accent-primary"
                  />
                </div>
                <p className="mt-1.5 text-xs text-muted-foreground">
                  Helps us understand which features are most useful to EV drivers.
                </p>
              </label>
            </div>

            <div className="flex flex-wrap justify-end gap-2.5">
              <Button type="button" variant="secondary" onClick={essentialOnly} className="h-10 px-4">
                Essential Only
              </Button>
              <Button type="button" onClick={savePreferences} className="bg-brand-gradient h-10 px-4 text-primary-foreground hover:opacity-95">
                Save Preferences
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
