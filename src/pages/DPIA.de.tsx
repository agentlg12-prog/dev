import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import { useEffect } from "react";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-3">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const SubSection = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="space-y-2 mt-4">
    <h3 className="text-base font-medium text-foreground">{title}</h3>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </div>
);

const Table = ({ headers, rows }: { headers: string[]; rows: string[][] }) => (
  <div className="overflow-x-auto">
    <table className="w-full text-sm border-collapse">
      <thead>
        <tr className="border-b border-border">
          {headers.map((h, i) => (
            <th key={i} className="text-left py-2 pr-4 font-semibold text-foreground">{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row, i) => (
          <tr key={i} className="border-b border-border/50">
            {row.map((cell, j) => (
              <td key={j} className="py-2 pr-4 text-muted-foreground">{cell}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

export default function DPIA_DE() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Datenschutz-Folgenabschätzung (DSFA)</h1>
          <p className="text-sm text-muted-foreground mt-1">RE-KEY — Zero-Waste-Marktplatz</p>
          <p className="text-xs text-muted-foreground mt-1">Version 1.0 — 9. Juni 2026</p>
        </div>

        <Section title="1. Einleitung">
          <p>
            Diese Datenschutz-Folgenabschätzung (DSFA) wird gemäß Artikel 35 der Datenschutz-Grundverordnung (EU) 2016/679 (DSGVO) für die von der RE-KEY-Plattform durchgeführten Verarbeitungsvorgänge erstellt.
          </p>
          <p>RE-KEY ist ein Zero-Waste-Community-Marktplatz, der es Nutzern ermöglicht, gebrauchte Gegenstände zu verschenken und abzuholen. Der Dienst ist als Web- und Mobile-Anwendung mit folgender Architektur aufgebaut:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Frontend:</strong> React/TypeScript SPA, gehostet auf Cloudflare Pages</li>
            <li><strong>Backend:</strong> Supabase (PostgreSQL, Auth, Edge Functions, Storage, pg_cron)</li>
            <li><strong>Zahlungen:</strong> Stripe (eingebettetes Checkout, Abonnements)</li>
            <li><strong>KI-Moderation:</strong> Google Gemini API</li>
            <li><strong>Geocoding:</strong> OpenStreetMap / Photon (server-seitig proxied)</li>
            <li><strong>Push-Benachrichtigungen:</strong> Firebase Cloud Messaging (FCM) / Apple Push Notification Service (APNs)</li>
            <li><strong>E-Mail:</strong> Resend (transaktionale E-Mails)</li>
          </ul>
        </Section>

        <Section title="2. Notwendigkeit und Verhältnismäßigkeit">
          <SubSection title="2.1 Rechtmäßigkeit der Verarbeitung (Art. 6 DSGVO)">
            <Table
              headers={["Zweck", "Rechtsgrundlage", "Datenkategorien"]}
              rows={[
                ["Kontoerstellung und -vertrag", "Vertragserfüllung (Art. 6.1.b)", "E-Mail, Anzeigename, Avatar, Land, Sprache"],
                ["Artikelveröffentlichung und -abholung", "Vertragserfüllung (Art. 6.1.b)", "Artikelbeschreibungen, Bilder, Standortdaten, Chat-Nachrichten"],
                ["Key-Käufe und Premium-Abonnement", "Vertragserfüllung (Art. 6.1.b)", "Transaktions-IDs, Beträge, Abonnementstatus"],
                ["Inhaltsmoderation (KI)", "Berechtigtes Interesse (Art. 6.1.f)", "Artikel Titel, Beschreibungen, Bilder, Chat-Nachrichten"],
                ["Geolokalisierung für nahegelegene Artikel", "Einwilligung (Art. 6.1.a)", "GPS-Koordinaten des Geräts"],
                ["Push-Benachrichtigungen", "Einwilligung (Art. 6.1.a)", "Gerätetokens, Benachrichtigungseinstellungen"],
                ["Rangliste und Ruf", "Vertragserfüllung (Art. 6.1.b)", "Punkte, abgeschlossene Tauschvorgänge, Stadtgebiet"],
                ["Betrugsprävention und Missbrauchserkennung", "Berechtigtes Interesse (Art. 6.1.f)", "Nutzungsmuster, Geräteinformationen"],
                ["Steuerliche und rechtliche Compliance", "Rechtliche Verpflichtung (Art. 6.1.c)", "Transaktionsaufzeichnungen, Rechnungen"],
              ]}
            />
          </SubSection>
          <SubSection title="2.2 Datenminimierung">
            <p>Die Plattform wendet die Grundsätze der Datenminimierung an:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Standortdaten:</strong> Exakte GPS-Koordinaten werden nie öffentlich angezeigt. Artikelstandorte werden mit einem stabilen zufälligen Offset von 300–500 m unscharf dargestellt.</li>
              <li><strong>Zahlungsdaten:</strong> Vollständige Kartendaten werden nicht von RE-KEY gespeichert. Stripe verarbeitet alle Zahlungsdaten.</li>
              <li><strong>Chat-Nachrichten:</strong> Nur für die Dauer des Tauschs gespeichert und bei Kontolöschung gelöscht.</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="3. Risikobewertung">
          <SubSection title="3.1 Hochriskante Verarbeitungstätigkeiten">
            <Table
              headers={["Risiko", "Beschreibung", "Wahrscheinlichkeit", "Schwere", "Minderung"]}
              rows={[
                ["Geolokalisierungs-Tracking", "Erfassung präziser GPS-Koordinaten könnte Bewegungen und Wohnanschrift offenlegen", "Mittel", "Hoch", "Einwilligungspflichtig; exakte Koordinaten nie öffentlich; 300–500 m unscharf"],
                ["KI-Inhaltsmoderation", "Automatische Verarbeitung von Nutzerinhalten mit möglichen Fehlern", "Mittel", "Mittel", "Menschlicher Einspruchsprozess; Fail-offen; alle Entscheidungen protokolliert"],
                ["Profiling (Rangliste)", "Monatliche Rangliste erstellt ein Reputationsprofil", "Niedrig", "Mittel", "Nur aktivitätsbasiert; keine sensiblen Schlüsse; Kontolöschung verfügbar"],
                ["Daten von Minderjährigen", "Plattform könnte von Minderjährigen unter dem Einwilligungsalter genutzt werden", "Mittel", "Hoch", "Altersangabe bei Registrierung; Datenlöschung verfügbar"],
                ["Datenübermittlung in Drittländer", "Daten werden von US-Anbietern verarbeitet (Stripe, Google, Supabase)", "Hoch", "Mittel", "Standardvertragsklauseln (SKS) und/oder Data Privacy Framework (DPF)"],
                ["Datenverletzung", "Unbefugter Zugriff auf Nutzerdatenbank", "Niedrig", "Hoch", "RLS auf allen Tabellen; Service-Rolle eingeschränkt; Verschlüsselung ruhend"],
              ]}
            />
          </SubSection>
          <SubSection title="3.2 Restrisiken">
            <p>Nach Anwendung der Minderungsmaßnahmen wird das Restrisiko für alle Verarbeitungstätigkeiten als <strong>NIEDRIG BIS MITTEL</strong> bewertet. Das höchste Restrisiko betrifft die Datenübermittlung in Drittländer, die durch vertragliche Garantien (SKS/DPA) gemindert wird.</p>
          </SubSection>
        </Section>

        <Section title="4. Technische und Organisatorische Maßnahmen">
          <SubSection title="4.1 Sicherheitsmaßnahmen">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Verschlüsselung bei der Übertragung:</strong> Alle Kommunikation über HTTPS/TLS 1.3</li>
              <li><strong>Verschlüsselung ruhend:</strong> Supabase PostgreSQL-Verschlüsselung ruhend</li>
              <li><strong>Zugangskontrolle:</strong> Row-Level Security (RLS) auf allen Datenbanktabellen; Service-Rolle-Zugriff auf Edge Functions beschränkt</li>
              <li><strong>Authentifizierung:</strong> Passwortlos (Magic Link) + Google OAuth; keine Passwortspeicherung</li>
              <li><strong>API-Sicherheit:</strong> JWT-basierte Authentifizierung auf allen Edge Functions; Webhook-Signaturverifizierung (Stripe HMAC)</li>
              <li><strong>Rate Limiting:</strong> Auf Edge Functions implementiert; KI-Moderationsquotenverwaltung</li>
              <li><strong>Audit-Protokollierung:</strong> Alle Moderationsentscheidungen protokolliert; Zahlungsereignisse idempotent</li>
            </ul>
          </SubSection>
          <SubSection title="4.2 Datenschutz durch Design">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Einwilligungsverwaltung:</strong> Granulares Einwilligungssystem mit localStorage-Persistenz und Echtzeit-Ereignissen</li>
              <li><strong>Datenminimierung:</strong> Nur notwendige Daten erhoben; exakter Standort nie öffentlich; Zahlungsdaten an Stripe delegiert</li>
              <li><strong>Zweckbindung:</strong> Jede Verarbeitungstätigkeit einer spezifischen Rechtsgrundlage zugeordnet</li>
              <li><strong>Speicherbegrenzung:</strong> Automatische Bereinigung über pg_cron; Kontolöschung löscht alle Nutzerdaten</li>
              <li><strong>Transparenz:</strong> Datenschutzerklärung und Nutzungsbedingungen in der App verfügbar; Einwilligungsbanner mit granularen Steuerelementen</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="5. Schlussfolgerung">
          <p>Die DSFA kommt zu dem Schluss, dass die von RE-KEY durchgeführten Verarbeitungsvorgänge mit den beschriebenen technischen und organisatorischen Maßnahmen ein <strong>niedriges bis mittleres Restrisiko</strong> für die Rechte und Freiheiten der betroffenen Personen darstellen.</p>
          <p>Die wichtigsten identifizierten Risiken betreffen:</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Verarbeitung von Geolokalisierungsdaten (gemindert durch Einwilligungspflicht und Unschärfe)</li>
            <li>KI-Inhaltsmoderation (gemindert durch menschlichen Einspruch und Fail-offen-Design)</li>
            <li>Datenübermittlung in Drittländer (gemindert durch SKS und DPA)</li>
          </ol>
          <p><strong>Empfehlung:</strong> Diese DSFA sollte überprüft und aktualisiert werden, wenn sich Verarbeitungstätigkeiten, Technologie oder geltende Gesetzgebung wesentlich ändern.</p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Siehe auch <Link to="/privacy" className="underline hover:text-foreground">Datenschutzerklärung</Link> und <Link to="/terms" className="underline hover:text-foreground">Nutzungsbedingungen</Link>.
        </p>
      </main>
    </div>
  );
}
