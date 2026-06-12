import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";

// Datenschutzerklärung — Deutsch (DSGVO Art. 13-14)
// ⚠️ VOR DEM GO-LIVE: von einem Anwalt/DPO validieren und [ZU VERVOLLSTÄNDIGEN] Felder ausfüllen.
const LEGAL_ENTITY = "[ZU VERVOLLSTÄNDIGEN: Name und Anschrift des Verantwortlichen]";
const CONTACT_EMAIL = "privacy@re-key.app";
const LAST_UPDATED = "5. Juni 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const PrivacyDE = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Datenschutzerklärung</h1>
          <p className="text-sm text-muted-foreground mt-1">Letzte Aktualisierung: {LAST_UPDATED}</p>
        </div>

        <Section title="1. Verantwortlicher">
          <p>
            Der Verantwortliche für die über die RE-KEY-App und -Website erhobenen personenbezogenen Daten ist {LEGAL_ENTITY}.
            Für Anfragen zu Ihren Daten können Sie uns unter{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a> kontaktieren.
          </p>
        </Section>

        <Section title="2. Welche Daten wir verarbeiten">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Konto</strong>: E-Mail-Adresse und, wenn Sie sich per Google anmelden, die Google-Konto-ID; Anzeigename, Stadt/Land, Sprache, Avatar.</li>
            <li><strong>Standort</strong>: Gerätestandort (nur mit Ihrer Einwilligung), um Ihnen nahegelegene Artikel anzuzeigen; die für Ihre Inhalte angegebene Adresse/Zone.</li>
            <li><strong>Artikel und Aktivität</strong>: veröffentlichte Angebote, freigeschaltete Artikel, Favoriten, Fragen, Rufpunkte und Ranglistenplatzierung.</li>
            <li><strong>Zahlungen</strong>: Für Key-Käufe und das Premium-Abonnement werden Zahlungsdaten von Stripe verarbeitet; wir speichern Transaktions-/Kunden-IDs, Beträge und Status, nicht die vollständigen Kartendaten.</li>
            <li><strong>Kommunikation</strong>: Chat-Nachrichten, die mit der anderen Partei eines Austauschs ausgetauscht werden.</li>
            <li><strong>Moderation</strong>: Texte und Bilder von Anzeigen und Nachrichten, die zur Moderation analysiert werden, sowie das Ergebnis der Entscheidung.</li>
            <li><strong>Benachrichtigungen</strong>: Gerätetokens für Push-Benachrichtigungen (wenn Sie zustimmen) und E-Mail-Einstellungen.</li>
            <li><strong>Technische Daten</strong>: Daten, die für den Betrieb unbedingt erforderlich sind (Anmeldesitzung, Sprache, Thema, Einwilligungseinstellungen).</li>
          </ul>
        </Section>

        <Section title="3. Zwecke und Rechtsgrundlagen">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Dienstleistungserbringung</strong> (Konto, Tausch, Zahlungen, Abonnement) — Vertragserfüllung, Art. 6.1.b DSGVO.</li>
            <li><strong>Präziser Standort, Push-Benachrichtigungen, nicht-essentieller Speicher</strong> — Einwilligung, Art. 6.1.a DSGVO (jederzeit widerrufbar).</li>
            <li><strong>Betrugsprävention, Missbrauchsprävention und Inhaltsmoderation</strong> — berechtigtes Interesse, Art. 6.1.f DSGVO.</li>
            <li><strong>Steuerliche Pflichten und Behördenanfragen</strong> — rechtliche Verpflichtung, Art. 6.1.c DSGVO.</li>
          </ul>
        </Section>

        <Section title="4. Empfänger und Auftragsverarbeiter">
          <p>Zur Erbringung der Dienstleistung beauftragen wir Anbieter, die Daten in unserem Auftrag verarbeiten:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Supabase</strong> — Datenbank, Authentifizierung, Speicher und Anwendungsfunktionen.</li>
            <li><strong>Stripe</strong> — Zahlungsabwicklung und Abonnements.</li>
            <li><strong>Google (Gemini)</strong> — automatische Inhaltsmoderation.</li>
            <li><strong>OpenStreetMap / Geocoding-Dienste</strong> — Umwandlung von Adressen in Koordinaten für die Karte.</li>
            <li><strong>Apple / Google</strong> — Weiterleitung von Push-Benachrichtigungen (APNs/FCM).</li>
          </ul>
        </Section>

        <Section title="5. Datenübermittlung in Drittländer">
          <p>
            Einige Anbieter (z. B. Stripe, Google) können Daten außerhalb der Europäischen Union verarbeiten. In solchen
            Fällen erfolgt die Übermittlung auf der Grundlage geeigneter Garantien (Standardvertragsklauseln und/oder Data
            Privacy Framework). Sie können bei den oben genannten Kontakten weitere Einzelheiten anfordern.
          </p>
        </Section>

        <Section title="6. Aufbewahrungsfristen">
          <p>
            Wir bewahren Daten für den Zeitraum auf, der für die Zwecke, für die sie erhoben wurden, erforderlich ist:
            Kontodaten, solange das Profil aktiv bleibt; Nachrichten und Moderationsprotokolle für den zur Sicherheit des
            Dienstes und zur Einhaltung erforderlichen Zeitraum; Zahlungsdaten aus steuerlichen Gründen. Bei Löschung des
            Kontos werden Ihre Daten gelöscht, es sei denn, das Gesetz verlangt eine weitere Aufbewahrung.
          </p>
        </Section>

        <Section title="7. Automatisierte Inhaltsmoderation">
          <p>
            Anzeigen und Nachrichten werden von einem KI-System analysiert, um illegale oder unangemessene Inhalte zu
            erkennen, und können automatisch blockiert werden. Sie haben das Recht auf menschliches Eingreifen, Ihre
            Meinung zu äußern und die Entscheidung über den Bereich <strong>Einsprüche</strong> anzufechten.
          </p>
        </Section>

        <Section title="8. Minderjährige">
          <p>
            Der Dienst ist nicht für Minderjährige unter dem in ihrem Land geltenden Mindestalter für digitale Einwilligung
            bestimmt (14 in Italien und Spanien, 15 in Frankreich, 16 in Deutschland, 13 im Vereinigten Königreich). Personen
            unter diesem Alter sollten sich nicht registrieren.
          </p>
        </Section>

        <Section title="9. Ihre Rechte">
          <p>
            Sie haben das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung, Widerspruch und Datenübertragbarkeit
            und können Ihre Einwilligung jederzeit widerrufen. Sie können Ihr Konto und alle damit verbundenen Daten über den
            Bereich Profil lösen oder uns unter{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a> anschreiben.
            Sie haben außerdem das Recht, sich bei der zuständigen Aufsichtsbehörde zu beschweren (in Deutschland: Ihre
            Landesdatenschutzbehörde).
          </p>
        </Section>

        <Section title="10. Änderungen dieser Erklärung">
          <p>
            Wir können diese Erklärung von Zeit zu Zeit aktualisieren. Bei wesentlichen Änderungen werden wir Sie über die
            App informieren. Das Datum oben gibt die letzte Aktualisierung an.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Siehe auch <Link to="/terms" className="underline hover:text-foreground">Nutzungsbedingungen</Link>.
        </p>
      </main>
    </div>
  );
};

export default PrivacyDE;
