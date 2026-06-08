import type { Locale } from "@/i18n/translations";

// urban_areas.name stores the bare municipality (e.g. "Roma"); we render it with
// a localised "urban area of <city>" wrapper. t() has no interpolation, so this
// lives as a small per-locale formatter.
const PATTERNS: Record<Locale, (city: string) => string> = {
  it: (c) => `Area urbana di ${c}`,
  en: (c) => `${c} urban area`,
  de: (c) => `Großraum ${c}`,
  es: (c) => `Área urbana de ${c}`,
  fr: (c) => `Zone urbaine de ${c}`,
};

/** Localised display name for an urban area, e.g. "Area urbana di Roma". */
export function formatUrbanAreaName(city: string | null | undefined, locale: Locale): string {
  const name = (city ?? "").trim();
  if (!name) return "";
  return (PATTERNS[locale] ?? PATTERNS.en)(name);
}
