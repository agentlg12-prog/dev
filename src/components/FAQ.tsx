import { useI18n } from "@/i18n/I18nContext";
import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

const FAQ = () => {
  const { t } = useI18n();
  const location = useLocation();
  const [openItem, setOpenItem] = useState<string | undefined>(undefined);

  const faqs = [
    { q: "faq.q1", a: "faq.a1" },
    { q: "faq.q2", a: "faq.a2" },
    { q: "faq.q3", a: "faq.a3" },
    { q: "faq.q4", a: "faq.a4" },
    { q: "faq.q5", a: "faq.a5" },
    { q: "faq.q6", a: "faq.a6" },
    { q: "faq.q7", a: "faq.a7" },
    { q: "faq.q8", a: "faq.a8" },
  ];

  useEffect(() => {
    const target = (location.state as any)?.openFaq as string | undefined;
    if (target) setOpenItem(target);
  }, [location.state]);

  return (
    <section id="faq" data-section="faq" className="py-12 sm:py-16 px-4 bg-background">
      <div className="max-w-2xl mx-auto">
        <h3 className="text-2xl sm:text-3xl font-bold text-foreground text-center mb-1.5 tracking-tight">
          {t("faq.title")}
        </h3>
        <p className="text-sm text-muted-foreground text-center mb-10">
          {t("faq.subtitle")}
        </p>

        <Accordion
          type="single"
          collapsible
          className="flex flex-col gap-2.5"
          value={openItem}
          onValueChange={setOpenItem}
        >
          {faqs.map((faq, i) => (
            <AccordionItem
              key={i}
              value={`faq-${i}`}
              className="ui-card rounded-xl border-none px-5 py-0.5 data-[state=open]:ring-1 data-[state=open]:ring-primary/25 transition-shadow"
            >
              <AccordionTrigger className="text-left text-foreground text-[15px] font-medium hover:no-underline py-4 gap-4">
                {t(faq.q)}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-[14px] leading-relaxed pb-4 whitespace-pre-line">
                {t(faq.a)}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </section>
  );
};

export default FAQ;
