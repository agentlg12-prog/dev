import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import { useI18n } from "@/i18n/I18nContext";

// Nutzungsbedingungen — Deutsch (DSA Art. 14 + Verbraucherschutz für Key/Premium)
// ⚠️ VOR DEM GO-LIVE: von einem Anwalt validieren und [ZU VERVOLLSTÄNDIGEN] Felder ausfüllen.
const LEGAL_ENTITY = "[ZU VERVOLLSTÄNDIGEN: Name und Anschrift des Betreibers]";
const CONTACT_EMAIL = "support@re-key.app";
const LAST_UPDATED = "5. Juni 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const TermsDE = () => {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Nutzungsbedingungen</h1>
          <p className="text-sm text-muted-foreground mt-1">Letzte Aktualisierung: {LAST_UPDATED}</p>
        </div>

        <Section title="1. Der Dienst und der Betreiber">
          <p>
            RE-KEY ist eine Plattform, die es Nutzern ermöglicht, Gegenstände unter Privatpersonen zu verschenken und
            abzuholen. Der Dienst wird betrieben von {LEGAL_ENTITY}. Für Kontakte:{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Konto und Mindestalter">
          <p>
            Um RE-KEY zu nutzen, müssen Sie ein Konto erstellen und mindestens das in Ihrem Land geltende digitale
            Einwilligungsalter erreichen (14 in Italien und Spanien, 15 in Frankreich, 16 in Deutschland, 13 im Vereinigten
            Königreich). Sie sind für die Richtigkeit der angegebenen Daten und die Sicherheit Ihres Zugangs
            verantwortlich.
          </p>
        </Section>

        <Section title="3. Inhaltsregeln und Moderation">
          <p>
            Es ist verboten, illegale oder unangemessene Inhalte zu veröffentlichen, einschließlich (beispielweise) Waffen,
            Drogen, gestohlene oder gefälschte Waren, gefährliche Materialien, Inhalte für Erwachsene, Hassinhalte oder
            personenbezogene Daten Dritter. Anzeigen und Nachrichten unterliegen einer <strong>automatischen Moderation
            mittels künstlicher Intelligenz</strong> und können blockiert werden. Wir können Inhalte entfernen, Konten
            einschränken oder sperren, die gegen diese Bedingungen verstoßen.
          </p>
        </Section>

        <Section title="4. Begründung der Entscheidungen und Beschwerden">
          <p>
            Wenn wir Inhalte blockieren oder ein Konto einschränken, geben wir eine Begründung an. Sie können eine Überprüfung
            der Entscheidung mit menschlichem Eingriff über den Bereich{" "}
            <Link to="/appeals" className="underline hover:text-foreground">Einsprüche</Link> beantragen.
            Sie können uns auch Inhalte melden, die Sie für illegal halten, indem Sie an{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a> schreiben.
          </p>
        </Section>

        <Section title="5. Keys">
          <p>
            {t("terms.key_internal_currency")}{" "}
            {t("terms.key_closed_loop")}{" "}
            {t("terms.key_no_cash_out")}{" "}
            {t("terms.key_returned_on_fail")}
          </p>
          <p>
            Keys werden in Euro über Stripe gekauft. Vor dem Kauf werden Ihnen der Gesamtpreis, die Menge und die
            Bedingungen angezeigt. Da es sich um sofort gelieferte digitale Inhalte handelt, verzichten Sie mit Ihrer
            Zustimmung zur sofortigen Ausführung auf Ihr <strong>14-tägiges Widerrufsrecht</strong> für bereits verwendete
            Keys.
          </p>
        </Section>

        <Section title="6. Premium-Abonnement">
          <p>
            Das Premium-Abonnement kostet 4,99 €/Monat und <strong>verlängert sich automatisch</strong> jeden Monat bis
            zur Kündigung. Sie können jederzeit über das Abonnement-Verwaltungsportal kündigen: Die Kündigung wird am Ende
            des bereits bezahlten Zeitraums wirksam. Preis und Verlängerungsdatum werden in der App angezeigt.
          </p>
        </Section>

        <Section title="7. Rangliste und Preise">
          <p>
            Die monatliche Rangliste vergibt Preise in Keys basierend auf Verdienst (Qualität und Quantität der
            abgeschlossenen Tauschvorgänge). Die Ranglistenregeln mit Kriterien, Zeitraum und Preisen werden in der App
            bereitgestellt. Die Teilnahme erfordert keinen Kauf von Keys.
          </p>
        </Section>

        <Section title="8. Haftung">
          <p>
            RE-KEY verbindet Nutzer, ist jedoch nicht Partei des Tauschs zwischen ihnen und garantiert nicht den Zustand
            der Gegenstände. Tauschvorgänge erfolgen unter der Verantwortung der beteiligten Nutzer, die sich verpflichten,
            sich gesetzeskonform und korrekt zu verhalten.
          </p>
        </Section>

        <Section title="9. Anwendbares Recht und Änderungen">
          <p>
            Vorbehaltlich zwingender Verbraucherschutzvorschriften unterliegen diesen Bedingungen italienisches Recht. Wir
            können diese Bedingungen aktualisieren: Bei wesentlichen Änderungen werden wir Sie in der App informieren.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Siehe auch <Link to="/privacy" className="underline hover:text-foreground">Datenschutzerklärung</Link>.
        </p>
      </main>
    </div>
  );
};

export default TermsDE;
