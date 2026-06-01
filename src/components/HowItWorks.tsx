import { Upload, Search, CreditCard, ArrowRight } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

const HowItWorks = () => {
  const { t } = useI18n();

  const steps = [
    { icon: Upload, titleKey: "how.step1.title", descKey: "how.step1.desc" },
    { icon: Search, titleKey: "how.step2.title", descKey: "how.step2.desc" },
    { icon: CreditCard, titleKey: "how.step3.title", descKey: "how.step3.desc" },
  ];

  return (
    <section className="relative py-14 sm:py-20 px-4 bg-secondary section-dots overflow-hidden">
      {/* warm glow anchored to the band, echoes the gold token accent */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 h-64 w-[40rem] max-w-full rounded-full bg-primary/10 blur-3xl"
      />

      <div className="relative max-w-5xl mx-auto">
        <h3 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-10 sm:mb-12">
          {t("how.title")}
        </h3>

        <ol className="flex flex-col sm:flex-row sm:items-stretch gap-5 sm:gap-3">
          {steps.map((step, i) => (
            <li key={i} className="contents">
              <div className="ui-card group relative flex-1 rounded-2xl border border-border bg-card pt-8 pb-6 px-5 hover:-translate-y-1">
                {/* Coin-style step number, half-overlapping the card edge */}
                <div className="absolute -top-5 left-5">
                  <div className="relative flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-b from-primary to-amber-600 text-primary-foreground font-extrabold text-sm ring-1 ring-amber-700/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_5px_12px_-3px_hsl(var(--primary)/0.6)]">
                    {String(i + 1).padStart(2, "0")}
                  </div>
                </div>

                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent text-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.5)] transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3">
                  <step.icon className="h-6 w-6" />
                </div>

                <h4 className="text-lg font-semibold text-foreground mb-1.5">
                  {t(step.titleKey)}
                </h4>
                <p className="text-sm leading-relaxed text-muted-foreground">
                  {t(step.descKey)}
                </p>
              </div>

              {/* Connector between steps (desktop only) */}
              {i < steps.length - 1 && (
                <div
                  aria-hidden
                  className="hidden sm:flex shrink-0 items-center self-center text-border"
                >
                  <ArrowRight className="h-5 w-5" />
                </div>
              )}
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
};

export default HowItWorks;
