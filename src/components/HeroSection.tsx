import { Button } from "@/components/ui/button";
import { Recycle } from "lucide-react";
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
      <p className="text-lg sm:text-xl text-muted-foreground max-w-xl mx-auto mb-10">
        {t("hero.subtitle")}
      </p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <Button variant="hero" size="lg" className="rounded-lg px-8 py-3.5" onClick={() => {
          const section = document.querySelector('[data-section="items"]');
          section?.scrollIntoView({ behavior: 'smooth' });
        }}>
          {t("hero.cta1")}
        </Button>
        <Button variant="hero-outline" size="lg" className="rounded-lg px-8 py-3.5" onClick={() => navigate("/publish")}>
          {t("hero.cta2")}
        </Button>
      </div>
    </section>
  );
};

export default HeroSection;
