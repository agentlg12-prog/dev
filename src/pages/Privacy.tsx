import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";

// Informativa privacy (GDPR artt. 13-14). Testo redatto sulla base dei
// trattamenti effettivamente presenti nel codice. Lingua: italiano (mercato
// primario); la localizzazione nelle altre lingue è tracciata come P2-19.
//
// ⚠️ PRIMA DEL GO-LIVE: far validare da un legale/DPO e completare i campi
// segnati [DA COMPLETARE] (ragione sociale, indirizzo, eventuale DPO).
const LEGAL_ENTITY = "[DA COMPLETARE: ragione sociale e indirizzo del titolare]";
const CONTACT_EMAIL = "privacy@re-key.app";
const LAST_UPDATED = "5 giugno 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const Privacy = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Torna alla home
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Informativa sulla privacy</h1>
          <p className="text-sm text-muted-foreground mt-1">Ultimo aggiornamento: {LAST_UPDATED}</p>
        </div>

        <Section title="1. Titolare del trattamento">
          <p>
            Il titolare del trattamento dei dati personali raccolti tramite l'app e il sito RE-KEY è {LEGAL_ENTITY}.
            Per qualsiasi richiesta relativa ai tuoi dati puoi scrivere a{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Quali dati trattiamo">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Account</strong>: indirizzo e-mail e, se accedi con Google, l'identificativo dell'account Google; nome visualizzato, città/paese, lingua, avatar.</li>
            <li><strong>Posizione</strong>: la posizione del dispositivo (solo se acconsenti) per mostrarti gli oggetti vicini; l'indirizzo/zona indicati per gli oggetti che pubblichi.</li>
            <li><strong>Oggetti e attività</strong>: annunci pubblicati, oggetti sbloccati, preferiti, domande, punteggio reputazione e posizione in classifica.</li>
            <li><strong>Pagamenti</strong>: per l'acquisto di chiavi (Key) e per l'abbonamento Premium, i dati di pagamento sono gestiti da Stripe; noi conserviamo identificativi di transazione/cliente, importi e stato, non i dati completi della carta.</li>
            <li><strong>Comunicazioni</strong>: i messaggi di chat scambiati con l'altra parte di uno scambio.</li>
            <li><strong>Moderazione</strong>: testi e immagini degli annunci e dei messaggi analizzati per la moderazione, e l'esito della decisione.</li>
            <li><strong>Notifiche</strong>: token del dispositivo per le notifiche push (se acconsenti) e preferenze e-mail.</li>
            <li><strong>Dati tecnici</strong>: dati strettamente necessari al funzionamento (sessione di accesso, lingua, tema, preferenze di consenso).</li>
          </ul>
        </Section>

        <Section title="3. Finalità e basi giuridiche">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Erogazione del servizio</strong> (account, scambi, pagamenti, abbonamento) — esecuzione del contratto, art. 6.1.b GDPR.</li>
            <li><strong>Geolocalizzazione precisa, notifiche push, storage non essenziale</strong> — consenso, art. 6.1.a GDPR (revocabile in qualsiasi momento).</li>
            <li><strong>Anti-frode, anti-abuso e moderazione dei contenuti</strong> — legittimo interesse, art. 6.1.f GDPR.</li>
            <li><strong>Adempimenti fiscali e richieste delle autorità</strong> — obbligo legale, art. 6.1.c GDPR.</li>
          </ul>
        </Section>

        <Section title="4. Destinatari e responsabili del trattamento">
          <p>Per fornire il servizio ci avvaliamo di fornitori che trattano i dati per nostro conto:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Supabase</strong> — database, autenticazione, storage e funzioni applicative.</li>
            <li><strong>Stripe</strong> — elaborazione dei pagamenti e degli abbonamenti.</li>
            <li><strong>Google (Gemini)</strong> — moderazione automatica dei contenuti.</li>
            <li><strong>OpenStreetMap / servizi di geocoding</strong> — conversione di indirizzi in coordinate per la mappa.</li>
            <li><strong>Apple / Google</strong> — instradamento delle notifiche push (APNs/FCM).</li>
          </ul>
        </Section>

        <Section title="5. Trasferimenti extra-UE">
          <p>
            Alcuni fornitori (es. Stripe, Google) possono trattare dati al di fuori dell'Unione Europea. In tali casi
            il trasferimento avviene sulla base di garanzie adeguate (Clausole Contrattuali Standard e/o Data Privacy
            Framework). Puoi richiederci maggiori dettagli ai contatti sopra indicati.
          </p>
        </Section>

        <Section title="6. Tempi di conservazione">
          <p>
            Conserviamo i dati per il tempo necessario alle finalità per cui sono raccolti: i dati dell'account finché
            il profilo resta attivo; i messaggi e i log di moderazione per il periodo necessario alla sicurezza del
            servizio e agli adempimenti; i dati di pagamento per gli obblighi fiscali. Alla cancellazione dell'account i
            tuoi dati vengono eliminati, salvo quanto la legge ci imponga di conservare.
          </p>
        </Section>

        <Section title="7. Moderazione automatizzata dei contenuti">
          <p>
            Gli annunci e i messaggi sono analizzati da un sistema di intelligenza artificiale per individuare contenuti
            illegali o inappropriati e possono essere bloccati automaticamente. Hai diritto di ottenere l'intervento
            umano, esprimere la tua opinione e contestare la decisione tramite la sezione <strong>Appelli</strong>.
          </p>
        </Section>

        <Section title="8. Minori">
          <p>
            Il servizio non è destinato a minori al di sotto dell'età del consenso digitale prevista nel proprio paese
            (14 anni in Italia e Spagna, 15 in Francia, 16 in Germania, 13 nel Regno Unito). Chi non raggiunge tale età
            non deve registrarsi.
          </p>
        </Section>

        <Section title="9. I tuoi diritti">
          <p>
            Hai diritto di accesso, rettifica, cancellazione, limitazione, opposizione e portabilità, e di revocare il
            consenso in qualsiasi momento. Puoi cancellare l'account e tutti i dati associati dalla sezione Profilo, o
            scriverci a <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
            Hai inoltre diritto di proporre reclamo all'autorità di controllo competente (in Italia, il Garante per la
            protezione dei dati personali).
          </p>
        </Section>

        <Section title="10. Modifiche a questa informativa">
          <p>
            Potremmo aggiornare questa informativa nel tempo. In caso di modifiche sostanziali ti informeremo tramite
            l'app. La data in alto indica l'ultimo aggiornamento.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Vedi anche i <Link to="/terms" className="underline hover:text-foreground">Termini di Servizio</Link>.
        </p>
      </main>
    </div>
  );
};

export default Privacy;
