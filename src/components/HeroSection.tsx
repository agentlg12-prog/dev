import { Button } from "@/components/ui/button";
import { Trophy } from "lucide-react";
import tokenIcon from "@/assets/logo.png";
import heroBg from "@/assets/hero-pixel-city.png";
import { useI18n } from "@/i18n/I18nContext";
import { useNavigate } from "react-router-dom";
import { scrollToSection } from "@/lib/scrollToSection";

const HeroSection = () => {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <section className="relative w-full max-w-full overflow-hidden sm:py-20 text-center px-4 py-[32px]">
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

      <h2 className="relative text-4xl sm:text-5xl lg:text-6xl font-extrabold text-foreground mb-6 leading-tight [text-shadow:0_1px_2px_hsl(var(--background)/0.8)]">
        {t("hero.title1")}<br />
        {t("hero.title2")}<br />
        <span className="text-primary">{t("hero.title3")}</span>
      </h2>
      <p className="relative text-lg sm:text-xl font-medium text-foreground/90 max-w-xl mx-auto mb-8 [text-shadow:0_1px_2px_hsl(var(--background)/0.8)]">
        {t("hero.subtitle")}
      </p>

      <div className="relative flex flex-col sm:flex-row gap-4 justify-center items-stretch sm:items-center w-full max-w-md sm:max-w-none mx-auto">
        <Button variant="hero" size="lg" className="rounded-lg px-8 py-3.5 shadow-lg backdrop-blur-sm bg-primary/85 hover:bg-primary/95" onClick={() => scrollToSection("token-banner", { offset: 20 })}>
          {t("hero.cta1")}
        </Button>
        <Button variant="hero-outline" size="lg" className="rounded-lg px-8 py-3.5 gap-2 bg-background/80 backdrop-blur-sm shadow-lg" onClick={() => navigate("/publish")}>
          <Trophy className="w-4 h-4" />
          {t("hero.cta2")}
        </Button>
        <Button variant="ghost" size="sm" className="rounded-lg px-3 py-1.5 h-8 text-xs gap-1.5 bg-background/70 backdrop-blur-sm shadow-md self-center" onClick={() => navigate("/leaderboard")}>
          <Trophy className="w-3.5 h-3.5" />
          {t("hero.cta_leaderboard")}
        </Button>
      </div>

      {/* Token info banner */}
      <div
        data-section="token-banner"
        className="relative w-full max-w-sm sm:w-fit sm:max-w-full mx-auto mt-8 scroll-mt-24 rounded-xl border border-primary/30 bg-card shadow-lg px-3 py-3 sm:p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:gap-3 text-left"
      >
        <div className="flex flex-row items-center gap-2 sm:gap-3 min-w-0">
          <div className="relative w-8 h-8 sm:w-10 sm:h-10 shrink-0">
          {/* Radar waves expanding from the token */}
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-primary/60 animate-token-radar"
          />
          <span
            aria-hidden
            className="absolute inset-0 rounded-full bg-primary/60 animate-token-radar"
            style={{ animationDelay: "1.32s" }}
          />
          <div className="relative w-full h-full rounded-full bg-primary/20 flex items-center justify-center">
            <img
              src={tokenIcon}
              alt="Token"
              width={20}
              height={20}
              className="w-4 h-4 sm:w-5 sm:h-5"
            />
          </div>
          </div>
          <p className="text-xs sm:text-sm font-semibold text-foreground sm:whitespace-nowrap text-left min-w-0 flex-1">
            {t("hero.token_text")}
          </p>
        </div>
        <Button
          variant="hero"
          size="sm"
          className="rounded-lg w-full sm:w-auto shrink-0 h-9 sm:h-8 px-3 text-xs shadow-md"
          onClick={() => navigate("/tokens")}
        >
          {t("hero.buy_now")}
        </Button>
      </div>
    </section>
  );
};

export default HeroSection;
