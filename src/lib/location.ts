// Browser geolocation with human errors. Phones only allow it on https (the tunnel URL) or localhost.

export type Fix = { lat: number; lng: number; accuracyM: number };
export type LocateResult = ({ ok: true } & Fix) | { ok: false; message: string };

/** Shared with /dev/diagnostics so the phone test uses exactly what search and the wizard use. */
export const GEO_OPTIONS: PositionOptions = { enableHighAccuracy: true, timeout: 15_000, maximumAge: 0 };
const OPTIONS = GEO_OPTIONS;

function unavailableMessage(): string | null {
  if (typeof window === "undefined" || !("geolocation" in navigator)) return "This browser can't share your location. Search for a place instead.";
  if (!window.isSecureContext) return "Location only works on a secure page. On a phone, open the https tunnel link, not a 192.168… address.";
  return null;
}

export function locationErrorMessage(err: GeolocationPositionError): string {
  if (err.code === err.PERMISSION_DENIED) return "Location is blocked for this site. Allow it in your browser's site settings, then try again.";
  if (err.code === err.POSITION_UNAVAILABLE) return "Your phone couldn't get a location fix. Turn on Location/GPS and try again.";
  return "Getting your location took too long. Try again, or search for a place instead.";
}

const toFix = (pos: GeolocationPosition): Fix => ({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracyM: pos.coords.accuracy });

/** One fresh, high-accuracy fix. */
export function locate(): Promise<LocateResult> {
  const blocked = unavailableMessage();
  if (blocked) return Promise.resolve({ ok: false, message: blocked });
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ ok: true, ...toFix(pos) }),
      (err) => resolve({ ok: false, message: locationErrorMessage(err) }),
      OPTIONS,
    );
  });
}

/** Live updates while the driver moves. Returns a function that stops watching. */
export function watchLocation(onFix: (fix: Fix) => void, onError: (message: string) => void): () => void {
  const blocked = unavailableMessage();
  if (blocked) {
    onError(blocked);
    return () => {};
  }
  const id = navigator.geolocation.watchPosition((pos) => onFix(toFix(pos)), (err) => onError(locationErrorMessage(err)), { ...OPTIONS, maximumAge: 5_000 });
  return () => navigator.geolocation.clearWatch(id);
}
