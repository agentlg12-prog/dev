import { useI18n } from "@/i18n/I18nContext";
import DPIAEN from "./DPIA.en";
import DPIAIT from "./DPIA.it";
import DPIADE from "./DPIA.de";
import DPIAES from "./DPIA.es";
import DPIAFR from "./DPIA.fr";

const locales: Record<string, React.ComponentType> = {
  it: DPIAIT,
  en: DPIAEN,
  de: DPIADE,
  es: DPIAES,
  fr: DPIAFR,
};

export default function DPIA() {
  const { locale } = useI18n();
  const lang = locale.split("-")[0];
  const Component = locales[lang] ?? DPIAEN;
  return <Component />;
}
