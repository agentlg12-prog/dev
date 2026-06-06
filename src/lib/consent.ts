// ePrivacy (art. 5(3)) / GDPR consent store.
//
// Single source of truth for the user's consent choices, kept in localStorage so
// it survives reloads and can be read from non-React code (the geolocation call
// sites are plain functions). React subscribes via `subscribe()`; imperative code
// reads with `geolocationAllowed()` etc. and can pop the banner with
// `requestConsent()`.
//
// "Essential" storage (auth session, chosen language/theme, this very consent
// record) is strictly necessary to provide the service the user asked for and is
// always allowed — it is NOT represented as a toggle here. Everything below is
// non-essential and defaults to OFF until the user decides.

export type ConsentCategory = "preferences" | "geolocation" | "notifications";

export interface ConsentState {
  /** Whether the user has made an explicit choice yet (controls the banner). */
  decided: boolean;
  /** Non-essential storage: remembered filters/preferences (e.g. last urban area). */
  preferences: boolean;
  /** Access to the device location (navigator.geolocation). */
  geolocation: boolean;
  /** Push / marketing notifications. */
  notifications: boolean;
  /** ISO timestamp of the last decision (audit trail). */
  updatedAt: string | null;
}

const STORAGE_KEY = "rekey.consent";
export const CONSENT_CHANGED_EVENT = "rekey:consent-change";
export const OPEN_CONSENT_EVENT = "rekey:open-consent";

const DEFAULT_STATE: ConsentState = {
  decided: false,
  preferences: false,
  geolocation: false,
  notifications: false,
  updatedAt: null,
};

export function getConsent(): ConsentState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw) as Partial<ConsentState>;
    return {
      decided: !!parsed.decided,
      preferences: !!parsed.preferences,
      geolocation: !!parsed.geolocation,
      notifications: !!parsed.notifications,
      updatedAt: parsed.updatedAt ?? null,
    };
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function write(state: ConsentState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    /* storage unavailable (private mode) — consent just won't persist */
  }
  // Notify in-tab listeners (the native `storage` event only fires cross-tab).
  try {
    window.dispatchEvent(new CustomEvent<ConsentState>(CONSENT_CHANGED_EVENT, { detail: state }));
  } catch {
    /* SSR / no window */
  }
}

/** Merge a partial choice, mark the banner as decided, stamp the time. */
export function setConsent(partial: Partial<Omit<ConsentState, "decided" | "updatedAt">>): ConsentState {
  const next: ConsentState = {
    ...getConsent(),
    ...partial,
    decided: true,
    updatedAt: new Date().toISOString(),
  };
  write(next);
  return next;
}

export function acceptAll(): ConsentState {
  return setConsent({ preferences: true, geolocation: true, notifications: true });
}

/** Reject everything non-essential (essential storage stays). */
export function rejectNonEssential(): ConsentState {
  return setConsent({ preferences: false, geolocation: false, notifications: false });
}

export function geolocationAllowed(): boolean {
  return getConsent().geolocation === true;
}

export function preferencesAllowed(): boolean {
  return getConsent().preferences === true;
}

export function notificationsAllowed(): boolean {
  return getConsent().notifications === true;
}

/** Ask the UI to open the consent banner/dialog, optionally focusing a category. */
export function requestConsent(focus?: ConsentCategory) {
  try {
    window.dispatchEvent(new CustomEvent(OPEN_CONSENT_EVENT, { detail: { focus } }));
  } catch {
    /* no window */
  }
}

/** Subscribe to consent changes (same-tab). Returns an unsubscribe function. */
export function subscribe(cb: (state: ConsentState) => void): () => void {
  const handler = (e: Event) => cb((e as CustomEvent<ConsentState>).detail ?? getConsent());
  window.addEventListener(CONSENT_CHANGED_EVENT, handler);
  return () => window.removeEventListener(CONSENT_CHANGED_EVENT, handler);
}
