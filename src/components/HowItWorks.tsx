import { Search, CreditCard, PackageCheck } from "lucide-react";
import { useI18n } from "@/i18n/I18nContext";

const HowItWorks = () => {
  const { t } = useI18n();

  const steps = [
    { icon: Search, titleKey: "how.step1.title", descKey: "how.step1.desc" },
    { icon: CreditCard, titleKey: "how.step2.title", descKey: "how.step2.desc" },
    { icon: PackageCheck, titleKey: "how.step3.title", descKey: "how.step3.desc" },
  ];

  return (
    <section className="py-12 sm:py-16 px-4 bg-secondary">
      <div className="max-w-6xl mx-auto">
        <h3 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-10">
          {t("how.title")}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-8">
          {steps.map((step, i) => (
            <div key={i} className="text-center">
              <div className="w-14 h-14 rounded-full bg-accent flex items-center justify-center mx-auto mb-4">
                <step.icon className="w-6 h-6 text-primary" />
              </div>
              <h4 className="text-lg font-semibold text-foreground mb-2">{t(step.titleKey)}</h4>
              <p className="text-muted-foreground">{t(step.descKey)}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;
