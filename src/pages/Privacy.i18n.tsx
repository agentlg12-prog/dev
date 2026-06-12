import { useI18n } from "@/i18n/I18nContext";
import PrivacyIT from "./Privacy";
import PrivacyEN from "./Privacy.en";
import PrivacyDE from "./Privacy.de";
import PrivacyES from "./Privacy.es";
import PrivacyFR from "./Privacy.fr";

const locales: Record<string, React.ComponentType> = {
  it: PrivacyIT,
  en: PrivacyEN,
  de: PrivacyDE,
  es: PrivacyES,
  fr: PrivacyFR,
};

export default function PrivacyRouter() {
  const { locale } = useI18n();
  const lang = locale.split("-")[0];
  const Component = locales[lang] ?? PrivacyIT;
  return <Component />;
}
