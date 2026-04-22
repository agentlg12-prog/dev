import { Button } from "@/components/ui/button";
import { Trophy } from "lucide-react";
import tokenIcon from "@/assets/logo.png";
import { useI18n } from "@/i18n/I18nContext";
import { useNavigate } from "react-router-dom";

const HeroSection = () => {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <section className="py-12 sm:py-20 text-center px-4">
      <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground mb-6 leading-tight">
        {t("hero.title1")}<br />
        {t("hero.title2")}<br />
        <span className="text-primary">{t("hero.title3")}</span>
      </h2>
      <p className="text-lg sm:text-xl text-muted-foreground max-w-xl mx-auto mb-8">
        {t("hero.subtitle")}
      </p>

      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Button variant="hero" size="lg" className="rounded-lg px-8 py-3.5" onClick={() => {
          const banner = document.querySelector('[data-section="token-banner"]');
          banner?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}>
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
        className="w-fit max-w-full mx-auto mt-8 scroll-mt-4 rounded-xl border border-primary/20 bg-primary/5 p-2.5 sm:p-4 flex flex-col sm:flex-row items-center gap-2 sm:gap-3 text-left"
      >
        <div className="w-7 h-7 sm:w-10 sm:h-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
          <img src={tokenIcon} alt="Token" width={20} height={20} className="w-3.5 h-3.5 sm:w-5 sm:h-5" />
        </div>
        <p className="text-xs sm:text-sm font-medium text-foreground sm:whitespace-nowrap text-center sm:text-left whitespace-pre-line">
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
