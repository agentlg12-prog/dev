import { useI18n } from "@/i18n/I18nContext";
import TermsIT from "./Terms.it";
import TermsEN from "./Terms.en";
import TermsDE from "./Terms.de";
import TermsES from "./Terms.es";
import TermsFR from "./Terms.fr";

const locales: Record<string, React.ComponentType> = {
  it: TermsIT,
  en: TermsEN,
  de: TermsDE,
  es: TermsES,
  fr: TermsFR,
};

export default function Terms() {
  const { locale } = useI18n();
  const lang = locale.split("-")[0];
  const Component = locales[lang] ?? TermsIT;
  return <Component />;
}
