import { useI18n } from "@/i18n/I18nContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ModerationDSA() {
  const { t } = useI18n();

  return (
    <div className="min-h-screen bg-background px-4 py-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <h1 className="text-3xl font-bold text-foreground">{t("dsa.title")}</h1>

        <Card>
          <CardHeader>
            <CardTitle>{t("dsa.notice.title")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>{t("dsa.notice.p1")}</p>
            <ul className="list-disc list-inside space-y-1">
              <li>{t("dsa.notice.step1")}</li>
              <li>{t("dsa.notice.step2")}</li>
              <li>{t("dsa.notice.step3")}</li>
              <li>{t("dsa.notice.step4")}</li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("dsa.recourse.title")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p>{t("dsa.recourse.p1")}</p>
            <ul className="list-disc list-inside space-y-1">
              <li>{t("dsa.recourse.opt1")}</li>
              <li>{t("dsa.recourse.opt2")}</li>
            </ul>
            <p>{t("dsa.recourse.p2")}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("dsa.ai.title")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <p><strong>{t("dsa.ai.tech")}</strong></p>
            <ul className="list-disc list-inside space-y-1">
              <li>{t("dsa.ai.li1")}</li>
              <li>{t("dsa.ai.li2")}</li>
              <li>{t("dsa.ai.li3")}</li>
            </ul>
            <p><strong>{t("dsa.ai.transparency")}</strong></p>
            <p>{t("dsa.ai.transparency_p")}</p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}