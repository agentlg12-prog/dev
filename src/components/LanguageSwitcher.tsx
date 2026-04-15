import { useI18n } from "@/i18n/I18nContext";
import { Globe } from "lucide-react";
import type { Locale } from "@/i18n/translations";

const FLAG: Record<Locale, string> = {
  it: "🇮🇹",
  en: "🇬🇧",
  de: "🇩🇪",
  es: "🇪🇸",
  fr: "🇫🇷",
};

const LanguageSwitcher = () => {
  const { locale, setLocale, locales } = useI18n();

  return (
    <div className="relative group">
      <button className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors p-2">
        <Globe className="w-4 h-4" />
        <span className="text-sm">{FLAG[locale]}</span>
      </button>
      <div className="absolute right-0 top-full mt-1 bg-card border border-border rounded-lg shadow-lg opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 min-w-[120px] max-w-[calc(100vw-1rem)]">
        {locales.map((l) => (
          <button
            key={l}
            onClick={() => setLocale(l)}
            className={`w-full text-left px-4 py-2 text-sm flex items-center gap-2 hover:bg-secondary transition-colors first:rounded-t-lg last:rounded-b-lg ${
              l === locale ? "text-primary font-medium" : "text-foreground"
            }`}
          >
            {FLAG[l]} {l.toUpperCase()}
          </button>
        ))}
      </div>
    </div>
  );
};

export default LanguageSwitcher;
