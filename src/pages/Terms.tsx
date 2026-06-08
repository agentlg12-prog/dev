import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";

// Termini di servizio (DSA art. 14 + tutela del consumatore per Key/Premium).
// Lingua: italiano (mercato primario); localizzazione tracciata come P2-19.
//
// ⚠️ PRIMA DEL GO-LIVE: far validare da un legale e completare [DA COMPLETARE].
const LEGAL_ENTITY = "[DA COMPLETARE: ragione sociale e indirizzo del gestore]";
const CONTACT_EMAIL = "support@re-key.app";
const LAST_UPDATED = "5 giugno 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const Terms = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Torna alla home
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Termini di Servizio</h1>
          <p className="text-sm text-muted-foreground mt-1">Ultimo aggiornamento: {LAST_UPDATED}</p>
        </div>

        <Section title="1. Il servizio e il gestore">
          <p>
            RE-KEY è una piattaforma che permette agli utenti di regalare e ritirare oggetti tra privati. Il servizio è
            gestito da {LEGAL_ENTITY}. Per contatti: {" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Account ed età minima">
          <p>
            Per usare RE-KEY devi creare un account e avere almeno l'età del consenso digitale prevista nel tuo paese
            (14 anni in Italia e Spagna, 15 in Francia, 16 in Germania, 13 nel Regno Unito). Sei responsabile della
            veridicità dei dati forniti e della sicurezza del tuo accesso.
          </p>
        </Section>

        <Section title="3. Regole sui contenuti e moderazione">
          <p>
            È vietato pubblicare contenuti illegali o inappropriati, tra cui (a titolo esemplificativo) armi, droghe,
            beni rubati o contraffatti, materiale pericoloso, contenuti per adulti, contenuti d'odio o dati personali di
            terzi. Gli annunci e i messaggi sono soggetti a <strong>moderazione automatica tramite intelligenza
            artificiale</strong> e possono essere bloccati. Possiamo rimuovere contenuti, limitare o sospendere account
            che violano questi termini.
          </p>
        </Section>

        <Section title="4. Motivazione delle decisioni e reclami">
          <p>
            Quando blocchiamo un contenuto o limitiamo un account ti forniamo una motivazione. Puoi chiedere il riesame
            della decisione, con intervento umano, tramite la sezione <Link to="/appeals" className="underline hover:text-foreground">Appelli</Link>.
            Puoi inoltre segnalarci contenuti che ritieni illegali scrivendo a{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="5. Chiavi (Key)">
          <p>
            Le Key sono una valuta interna all'app che serve a sbloccare oggetti. Si acquistano in euro tramite Stripe.
            Le Key <strong>non sono moneta, non sono rimborsabili in denaro contante e non sono trasferibili tra
            utenti</strong>; possono essere utilizzate solo all'interno di RE-KEY. Quando un ritiro non va a buon fine,
            la chiave viene restituita all'utente. Prima dell'acquisto ti vengono
            indicati il prezzo totale, la quantità e le condizioni. Trattandosi di contenuto digitale fornito
            immediatamente, acconsentendo all'esecuzione immediata <strong>perdi il diritto di recesso di 14 giorni</strong>
            sulle Key già utilizzate.
          </p>
        </Section>

        <Section title="6. Abbonamento Premium">
          <p>
            L'abbonamento Premium costa 4,99 €/mese e <strong>si rinnova automaticamente</strong> ogni mese fino alla
            disdetta. Puoi disdire in qualsiasi momento dal portale di gestione abbonamento: la disdetta ha effetto al
            termine del periodo già pagato. Il prezzo e la data di rinnovo sono indicati nell'app.
          </p>
        </Section>

        <Section title="7. Classifiche e premi">
          <p>
            La classifica mensile assegna premi in Key in base al merito (qualità e quantità degli scambi completati).
            Il regolamento della classifica, con criteri, periodo e premi, è reso disponibile nell'app. La
            partecipazione non richiede l'acquisto di Key.
          </p>
        </Section>

        <Section title="8. Responsabilità">
          <p>
            RE-KEY mette in contatto gli utenti ma non è parte degli scambi tra di essi e non garantisce lo stato degli
            oggetti. Gli scambi avvengono sotto la responsabilità degli utenti coinvolti, che si impegnano a comportarsi
            in modo lecito e corretto.
          </p>
        </Section>

        <Section title="9. Legge applicabile e modifiche">
          <p>
            Salvo norme inderogabili a tutela del consumatore, ai presenti termini si applica la legge italiana.
            Possiamo aggiornare questi termini: in caso di modifiche sostanziali te ne daremo avviso nell'app.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Vedi anche l'<Link to="/privacy" className="underline hover:text-foreground">Informativa sulla privacy</Link>.
        </p>
      </main>
    </div>
  );
};

export default Terms;
