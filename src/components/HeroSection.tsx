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
    <section className="relative overflow-hidden sm:py-20 text-center px-4 py-[32px]">
      {/* Scrolling pixel-art background */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-0 opacity-25"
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
        {/* Soft top-to-bottom fade to keep text readable */}
        <div className="absolute inset-0 bg-gradient-to-b from-background/40 via-background/60 to-background" />
      </div>

      <h2 className="relative text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground mb-6 leading-tight">
        {t("hero.title1")}<br />
        {t("hero.title2")}<br />
        <span className="text-primary">{t("hero.title3")}</span>
      </h2>
      <p className="relative text-lg sm:text-xl text-muted-foreground max-w-xl mx-auto mb-8">
        {t("hero.subtitle")}
      </p>

      <div className="relative flex flex-col sm:flex-row gap-4 justify-center">
        <Button variant="hero" size="lg" className="rounded-lg px-8 py-3.5" onClick={() => scrollToSection("token-banner")}>
          {t("hero.cta1")}
        </Button>
        <Button variant="hero-outline" size="lg" className="rounded-lg px-8 py-3.5 gap-2" onClick={() => navigate("/publish")}>
          <Trophy className="w-4 h-4" />
          {t("hero.cta2")}
        </Button>
        <Button variant="ghost" size="lg" className="rounded-lg px-8 py-3.5 gap-2" onClick={() => navigate("/leaderboard")}>
          <Trophy className="w-4 h-4" />
          {t("hero.cta_leaderboard")}
        </Button>
      </div>

      {/* Token info banner */}
      <div
        data-section="token-banner"
        className="w-fit max-w-full mx-auto mt-8 scroll-mt-4 rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 sm:p-4 flex flex-row items-center gap-2 sm:gap-3 text-left"
      >
        <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
          <img src={tokenIcon} alt="Token" width={20} height={20} className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
        </div>
        <p className="text-xs sm:text-sm font-medium text-foreground sm:whitespace-nowrap text-left whitespace-pre-line">
          {t("hero.token_text")}
        </p>
        <Button
          variant="hero"
          size="sm"
          className="rounded-lg shrink-0 h-7 sm:h-8 px-2.5 sm:px-3 text-xs"
          onClick={() => navigate("/tokens")}
        >
          {t("hero.buy_now")}
        </Button>
      </div>
    </section>
  );
};

export default HeroSection;
