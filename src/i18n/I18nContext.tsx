import React, { createContext, useContext, useState, useCallback, useMemo } from "react";
import { translations, detectLocale, type Locale } from "./translations";

interface I18nContextValue {
  locale: Locale;
  setLocale: (l: Locale) => void;
  t: (key: string) => string;
  locales: Locale[];
}

const LOCALES: Locale[] = ["it", "en", "de", "es", "fr"];

const defaultValue: I18nContextValue = {
  locale: "it",
  setLocale: () => {},
  t: (key: string) => translations.it[key] ?? key,
  locales: LOCALES,
};

const I18nContext = createContext<I18nContextValue>(defaultValue);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocale] = useState<Locale>(detectLocale);

  const t = useCallback(
    (key: string) => translations[locale]?.[key] ?? translations.it[key] ?? key,
    [locale]
  );

  const value = useMemo(
    () => ({ locale, setLocale, t, locales: LOCALES }),
    [locale, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  return useContext(I18nContext);
}
