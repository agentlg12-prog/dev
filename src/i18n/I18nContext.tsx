import React, { createContext, useContext, useState, useCallback, useMemo, useEffect } from "react";
import { translations, detectLocale, type Locale } from "./translations";

interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string) => string;
  locales: Locale[];
}

const LOCALES: Locale[] = ["it", "en", "de", "es", "fr"];
const STORAGE_KEY = "rekey.locale";

function initialLocale(): Locale {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && saved in translations) return saved as Locale;
  } catch {
    /* localStorage unavailable (private mode / SSR) */
  }
  return detectLocale();
}

const defaultValue: I18nContextValue = {
  locale: "it",
  setLocale: () => {},
  t: (key: string) => translations.it[key] ?? key,
  locales: LOCALES,
};

const I18nContext = createContext<I18nContextValue>(defaultValue);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(initialLocale);

  // Persist the chosen language and keep <html lang> in sync (a11y/SEO: screen
  // readers and translation tools rely on it; the static index.html says "en").
  const setLocale = useCallback((l: Locale) => {
    setLocaleState(l);
    try {
      localStorage.setItem(STORAGE_KEY, l);
    } catch {
      /* ignore persistence failures */
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const t = useCallback(
    (key: string) => translations[locale]?.[key] ?? translations.it[key] ?? key,
    [locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, t, locales: LOCALES }),
    [locale, setLocale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
