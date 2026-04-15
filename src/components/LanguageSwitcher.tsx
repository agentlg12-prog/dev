import { useI18n } from "@/i18n/I18nContext";
import { Globe } from "lucide-react";
import type { Locale } from "@/i18n/translations";
import { useEffect, useRef, useState } from "react";

const FLAG: Record<Locale, string> = {
  it: "🇮🇹",
  en: "🇬🇧",
  de: "🇩🇪",
  es: "🇪🇸",
  fr: "🇫🇷",
};

const LanguageSwitcher = () => {
  const { locale, setLocale, locales } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("touchstart", handlePointerDown);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("touchstart", handlePointerDown);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative w-full sm:w-auto">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="flex w-full items-center justify-between gap-1.5 p-2 text-muted-foreground transition-colors hover:text-foreground sm:w-auto sm:justify-start"
      >
        <Globe className="w-4 h-4" />
        <span className="text-sm">{FLAG[locale]}</span>
      </button>
      <div
        className={`absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-lg border border-border bg-card shadow-lg transition-all sm:left-auto sm:right-0 sm:min-w-[120px] ${
          open ? "visible opacity-100" : "invisible pointer-events-none opacity-0"
        }`}
      >
        {locales.map((l) => (
          <button
            key={l}
            type="button"
            onClick={() => {
              setLocale(l);
              setOpen(false);
            }}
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
