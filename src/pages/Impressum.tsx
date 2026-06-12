import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";

// Impressum — Deutsch (§ 5 TMG / § 18 MStV)
// Obbligo legale per siti web con sede o target in Germania/Austria/Svizzera.
//
// ⚠️ PRIMA DEL GO-LIVE: completare tutti i campi [DA COMPLETARE].
const LEGAL_ENTITY = "[DA COMPLETARE: ragione sociale / nome completo]";
const ADDRESS = "[DA COMPLETARE: indirizzo completo]";
const EMAIL = "support@re-key.app";
const PHONE = "[DA COMPLETARE: telefono, se applicabile]";
const VAT_ID = "[DA COMPLETARE: P.IVA / USt-IdNr.]";
const COMMERCIAL_REGISTER = "[DA COMPLETARE: Registro delle imprese / Handelsregister]";
const SUPERVISORY_AUTHORITY = "[DA COMPLETARE: Autorità di vigilanza competente]";

export default function Impressum() {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Zurück zur Startseite
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Impressum</h1>
          <p className="text-sm text-muted-foreground mt-1">Angaben gemäß § 5 TMG</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Anbieter</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {LEGAL_ENTITY}<br />
            {ADDRESS}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Kontakt</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            E-Mail: <a href={`mailto:${EMAIL}`} className="underline hover:text-foreground">{EMAIL}</a><br />
            {PHONE && <>Telefon: {PHONE}<br /></>}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Umsatzsteuer-ID</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {VAT_ID}
          </p>
        </section>

        {COMMERCIAL_REGISTER && (
          <section className="space-y-2">
            <h2 className="text-lg font-semibold text-foreground">Handelsregister</h2>
            <p className="text-sm text-muted-foreground leading-relaxed">
              {COMMERCIAL_REGISTER}
            </p>
          </section>
        )}

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Verantwortlich für den Inhalt nach § 55 Abs. 2 RStV</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            {LEGAL_ENTITY}<br />
            {ADDRESS}
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Online-Streitbeilegung</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Die Europäische Kommission stellt eine Plattform zur Online-Streitbeilegung (OS) bereit:
            <a href="https://ec.europa.eu/consumers/odr/" target="_blank" rel="noopener noreferrer" className="underline hover:text-foreground"> https://ec.europa.eu/consumers/odr/</a>.
            Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Haftung für Inhalte</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Als Diensteanbieter sind wir gemäß § 7 Abs.1 TMG für eigene Inhalte auf diesen Seiten nach den allgemeinen Gesetzen verantwortlich.
            Nach §§ 8 bis 10 TMG sind wir als Diensteanbieter jedoch nicht verpflichtet, übermittelte oder gespeicherte fremde Informationen zu überwachen oder nach Umständen zu forschen, die auf eine rechtswidrige Tätigkeit hinweisen.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-lg font-semibold text-foreground">Urheberrecht</h2>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Die durch die Seitenbetreiber erstellten Inhalte und Werke auf diesen Seiten unterliegen dem deutschen Urheberrecht.
            Die Vervielfältigung, Bearbeitung, Verbreitung und jede Art der Verwertung außerhalb der Grenzen des Urheberrechtes bedürfen der schriftlichen Zustimmung des jeweiligen Autors bzw. Erstellers.
          </p>
        </section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Siehe auch <Link to="/privacy" className="underline hover:text-foreground">Datenschutzerklärung</Link> und <Link to="/terms" className="underline hover:text-foreground">Nutzungsbedingungen</Link>.
        </p>
      </main>
    </div>
  );
}
