import { Button } from "@/components/ui/button";
import { Trophy } from "lucide-react";
import keyIcon from "@/assets/logo.svg";
import heroBg from "@/assets/hero-pixel-city.png";
import { useI18n } from "@/i18n/I18nContext";
import { useNavigate } from "react-router-dom";
import { scrollToSection } from "@/lib/scrollToSection";
import { useEffect, useRef, useState } from "react";

const HeroSection = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const sectionRef = useRef<HTMLElement>(null);
  const [minHeight, setMinHeight] = useState<string>();

  // Size the hero to exactly fill the viewport below everything above it
  // (header + any safe-area inset). We subtract the *measured* top offset from
  // 100svh (the small viewport = URL-bar-visible height). svh is stable: it does
  // NOT grow when mobile Chrome retracts the address bar, so the city never
  // overshoots the fold. window.innerHeight would do exactly that, which is why
  // the previous approach cut off the bottom of the city on some Android phones.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const compute = () => {
      // Absolute Y of the hero's top = everything stacked above it (header +
      // safe-area). Independent of scroll position and of the address-bar state.
      const heroDocTop = el.getBoundingClientRect().top + window.scrollY;
      setMinHeight(`calc(100svh - ${Math.max(0, Math.round(heroDocTop))}px)`);
    };
    compute();
    window.addEventListener("resize", compute);
    window.addEventListener("orientationchange", compute);
    // Web font swap can change the header height after first paint.
    document.fonts?.ready?.then(compute).catch(() => {});
    return () => {
      window.removeEventListener("resize", compute);
      window.removeEventListener("orientationchange", compute);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      style={minHeight ? { minHeight } : undefined}
      className="relative overflow-hidden text-center px-4 py-8 flex flex-col items-center justify-center min-h-[calc(100svh-73px)] sm:min-h-[calc(100svh-81px)]"
    >
      {/* Scrolling pixel-art background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 opacity-90"
      >
        <div
          className="absolute inset-y-0 left-0 hero-bg-scroll"
          style={{
            width: "200%",
            backgroundImage: `url(${heroBg})`,
            backgroundRepeat: "repeat-x",
            backgroundSize: "auto 100%",
            imageRendering: "pixelated",
          }}
        />
        {/* Soft overlay to keep text readable */}
        <div className="absolute inset-0 bg-background/50" />
      </div>

      <div style={{ perspective: '800px' }} className="relative w-full flex flex-col items-center">
        <h2 className="hero-3d-text hero-3d-title relative text-4xl sm:text-5xl lg:text-6xl font-extrabold text-foreground mb-6 leading-tight">
          {t("hero.title1")}<br />
          {t("hero.title2")}<br />
          <span className="text-primary">{t("hero.title3")}</span>
        </h2>
        <p
          className="hero-3d-text relative text-lg sm:text-xl max-w-2xl mx-auto mb-8 flex flex-wrap justify-center items-center gap-x-3 gap-y-1 tracking-tight"
          style={{
            WebkitTextStroke: '1px hsl(0 0% 100% / 0.9)',
            textShadow: '0 1px 0 hsl(0 0% 100% / 0.8), 0 2px 0 hsl(0 0% 100% / 0.5), 0 3px 4px hsl(0 0% 0% / 0.25)',
          }}
        >
          <span className="font-normal text-foreground/90">{t("hero.subtitle1")}</span>
          <span className="font-semibold text-foreground/95">{t("hero.subtitle2")}</span>
          <span className="font-bold text-primary border-b-2 border-primary/25 pb-0.5">{t("hero.subtitle3")}</span>
        </p>
      </div>

      <div className="relative w-full max-w-xs sm:max-w-none mx-auto flex flex-col sm:flex-row gap-4 justify-center">
        <Button variant="hero" size="lg" className="w-full sm:w-auto rounded-lg px-8 py-3.5 shadow-lg backdrop-blur-sm bg-primary/85 hover:bg-primary/95" onClick={() => navigate("/publish")}>
          {t("hero.cta2")}
        </Button>
        <Button variant="hero-outline" size="lg" className="w-full sm:w-auto justify-center rounded-lg px-8 py-3.5 gap-2 bg-background/80 backdrop-blur-sm shadow-lg" onClick={() => scrollToSection("items", { offset: 20 })}>
          {t("hero.cta1")}
        </Button>
        <Button variant="ghost" size="sm" className="rounded-lg px-3 py-1.5 h-8 text-xs gap-1.5 bg-background/70 backdrop-blur-sm shadow-md self-center" onClick={() => navigate("/leaderboard")}>
          <Trophy className="w-3.5 h-3.5 shrink-0" />
          {t("hero.cta_leaderboard")}
        </Button>
      </div>

      {/* Key info banner */}
      <div
        data-section="key-banner"
        className="relative w-fit max-w-full mx-auto mt-8 scroll-mt-24 rounded-xl border border-primary/30 bg-card shadow-lg px-3 py-2 sm:p-4 flex flex-row items-center gap-3 sm:gap-4 text-left"
      >
        <div className="relative w-7 h-7 sm:w-10 sm:h-10 shrink-0">
          {/* Radar waves expanding from the key */}
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar"
          />
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-primary/60 animate-key-radar"
            style={{ animationDelay: "1.32s" }}
          />
          <div className="relative w-full h-full rounded-full bg-primary/20 flex items-center justify-center">
            <img
              src={keyIcon}
              alt="Key"
              width={20}
              height={20}
              className="w-3.5 h-3.5 sm:w-5 sm:h-5"
            />
          </div>
        </div>
        <p className="text-xs sm:text-sm font-semibold text-foreground sm:whitespace-nowrap text-left">
          {t("hero.token_text")}
        </p>
        <Button
          variant="hero"
          size="sm"
          className="rounded-lg shrink-0 h-7 sm:h-8 px-2.5 sm:px-3 text-xs shadow-md"
          onClick={() => navigate("/keys")}
        >
          {t("hero.buy_now")}
        </Button>
      </div>
    </section>
  );
};

export default HeroSection;
