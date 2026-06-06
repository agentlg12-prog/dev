import React, { createContext, useContext, useEffect, useState, useCallback, useMemo } from "react";
import {
  type ConsentState,
  type ConsentCategory,
  getConsent,
  setConsent as persistConsent,
  acceptAll as persistAcceptAll,
  rejectNonEssential as persistRejectNonEssential,
  subscribe,
  OPEN_CONSENT_EVENT,
} from "@/lib/consent";
import ConsentBanner from "@/components/ConsentBanner";

interface ConsentContextValue {
  consent: ConsentState;
  acceptAll: () => void;
  rejectNonEssential: () => void;
  setConsent: (partial: Partial<Omit<ConsentState, "decided" | "updatedAt">>) => void;
  /** Open the consent dialog (e.g. from a footer "Cookie & consensi" link). */
  openPreferences: (focus?: ConsentCategory) => void;
}

const ConsentContext = createContext<ConsentContextValue | null>(null);

export function ConsentProvider({ children }: { children: React.ReactNode }) {
  const [consent, setConsentState] = useState<ConsentState>(getConsent);
  // Banner is shown until a choice is made; the dialog is the "manage" surface.
  const [dialogOpen, setDialogOpen] = useState(false);
  const [focusCategory, setFocusCategory] = useState<ConsentCategory | undefined>(undefined);

  // Keep React state in sync with the localStorage-backed store (changes can come
  // from imperative code that calls setConsent directly).
  useEffect(() => subscribe(setConsentState), []);

  // Imperative code (geolocation gates, footer link) can ask us to open the UI.
  useEffect(() => {
    const handler = (e: Event) => {
      const focus = (e as CustomEvent<{ focus?: ConsentCategory }>).detail?.focus;
      setFocusCategory(focus);
      setDialogOpen(true);
    };
    window.addEventListener(OPEN_CONSENT_EVENT, handler);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, handler);
  }, []);

  const acceptAll = useCallback(() => setConsentState(persistAcceptAll()), []);
  const rejectNonEssential = useCallback(() => setConsentState(persistRejectNonEssential()), []);
  const setConsent = useCallback(
    (partial: Partial<Omit<ConsentState, "decided" | "updatedAt">>) =>
      setConsentState(persistConsent(partial)),
    []
  );
  const openPreferences = useCallback((focus?: ConsentCategory) => {
    setFocusCategory(focus);
    setDialogOpen(true);
  }, []);

  const value = useMemo(
    () => ({ consent, acceptAll, rejectNonEssential, setConsent, openPreferences }),
    [consent, acceptAll, rejectNonEssential, setConsent, openPreferences]
  );

  return (
    <ConsentContext.Provider value={value}>
      {children}
      <ConsentBanner
        dialogOpen={dialogOpen}
        onDialogOpenChange={setDialogOpen}
        focusCategory={focusCategory}
      />
    </ConsentContext.Provider>
  );
}

export function useConsent() {
  const ctx = useContext(ConsentContext);
  if (!ctx) throw new Error("useConsent must be used within a ConsentProvider");
  return ctx;
}
