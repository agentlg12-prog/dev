import { Button } from "@/components/ui/button";
import { Recycle, Trophy } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";
import { useNavigate } from "react-router-dom";

const HeroSection = () => {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <section className="py-12 sm:py-20 text-center px-4">
      <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-accent text-accent-foreground rounded-full text-sm font-medium mb-6">
        <Recycle className="w-4 h-4" />
        {t("hero.badge")}
      </div>
      <h2 className="text-4xl sm:text-5xl lg:text-6xl font-bold text-foreground mb-6 leading-tight">
        {t("hero.title1")}<br />
        {t("hero.title2")}<br />
        <span className="text-primary">{t("hero.title3")}</span>
      </h2>
      <p className="text-lg sm:text-xl text-muted-foreground max-w-xl mx-auto mb-8">
        {t("hero.subtitle")}
      </p>

      {/* Challenge banner */}
      <div className="max-w-md mx-auto mb-8 rounded-xl border border-primary/20 bg-primary/5 p-4 flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center shrink-0">
          <Trophy className="w-5 h-5 text-primary" />
        </div>
        <p className="text-sm font-medium text-foreground text-left">
          {t("hero.challenge_text")}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Button variant="hero" size="lg" className="rounded-lg px-8 py-3.5" onClick={() => {
          const section = document.querySelector('[data-section="items"]');
          section?.scrollIntoView({ behavior: 'smooth' });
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
    </section>
  );
};

export default HeroSection;
