import { useLocation, useNavigate, Link } from "react-router-dom";
import { useEffect } from "react";
import { ArrowLeft, Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import Header from "@/components/Header";
import { useI18n } from "@/i18n/I18nContext";
import logoImg from "@/assets/logo.png";
import heroBg from "@/assets/hero-pixel-city.png";

const NotFound = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useI18n();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />
      <main className="relative flex-1 flex items-center justify-center px-4 py-16 overflow-hidden">
        {/* Faint pixel-city skyline, echoing the hero */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 opacity-[0.07]"
          style={{
            backgroundImage: `url(${heroBg})`,
            backgroundRepeat: "repeat-x",
            backgroundSize: "auto 100%",
            backgroundPosition: "center bottom",
            imageRendering: "pixelated",
          }}
        />

        <div className="relative text-center max-w-md">
          {/* 404 — the "0" is the RE-TOKEN coin */}
          <div className="flex items-center justify-center gap-2 sm:gap-3 mb-6 select-none">
            <span className="text-7xl sm:text-8xl font-extrabold text-foreground tracking-tighter [text-shadow:0_2px_0_hsl(var(--border))]">
              4
            </span>
            <span className="relative inline-flex h-[4.5rem] w-[4.5rem] sm:h-24 sm:w-24 items-center justify-center">
              <span aria-hidden className="absolute inset-0 rounded-full bg-primary/30 blur-2xl" />
              <img
                src={logoImg}
                alt="0"
                className="relative h-full w-full object-contain drop-shadow-[0_6px_14px_hsl(var(--primary)/0.45)]"
              />
            </span>
            <span className="text-7xl sm:text-8xl font-extrabold text-foreground tracking-tighter [text-shadow:0_2px_0_hsl(var(--border))]">
              4
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold text-foreground mb-3">
            {t("notfound.title")}
          </h1>
          <p className="text-muted-foreground mb-8 leading-relaxed">
            {t("notfound.desc")}
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Button asChild size="lg" className="rounded-lg gap-2">
              <Link to="/">
                <Compass className="w-4 h-4" />
                {t("notfound.cta")}
              </Link>
            </Button>
            <Button
              variant="ghost"
              size="lg"
              className="rounded-lg gap-2"
              onClick={() => navigate(-1)}
            >
              <ArrowLeft className="w-4 h-4" />
              {t("nav.explore")}
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
};

export default NotFound;
