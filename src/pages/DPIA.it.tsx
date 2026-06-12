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

export default function DPIA_IT() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Torna alla home
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Valutazione d'Impatto sulla Protezione dei Dati (DPIA)</h1>
          <p className="text-sm text-muted-foreground mt-1">RE-KEY — Marketplace Zero Waste</p>
          <p className="text-xs text-muted-foreground mt-1">Versione 1.0 — 9 giugno 2026</p>
        </div>

        <Section title="1. Introduzione">
          <p>
            La presente Valutazione d'Impatto sulla Protezione dei Dati (DPIA) è redatta ai sensi dell'Art. 35 del Regolamento (UE) 2016/679 (GDPR) per le operazioni di trattamento effettuate dalla piattaforma RE-KEY.
          </p>
          <p>RE-KEY è un marketplace comunitario zero-waste che permette agli utenti di regalare e ritirare oggetti usati. Il servizio è accessibile via web e mobile con la seguente architettura:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Frontend:</strong> React/TypeScript SPA, hostata su Cloudflare Pages</li>
            <li><strong>Backend:</strong> Supabase (PostgreSQL, Auth, Edge Functions, Storage, pg_cron)</li>
            <li><strong>Pagamenti:</strong> Stripe (checkout embedded, abbonamenti)</li>
            <li><strong>Moderazione AI:</strong> Google Gemini API</li>
            <li><strong>Geocoding:</strong> OpenStreetMap / Photon (proxied server-side)</li>
            <li><strong>Notifiche Push:</strong> Firebase Cloud Messaging (FCM) / Apple Push Notification Service (APNs)</li>
            <li><strong>Email:</strong> Resend (email transazionali)</li>
          </ul>
        </Section>

        <Section title="2. Necessità e Proporzionalità">
          <SubSection title="2.1 Liceità del Trattamento (Art. 6 GDPR)">
            <Table
              headers={["Finalità", "Base Giuridica", "Categorie di Dati"]}
              rows={[
                ["Creazione e gestione account", "Esecuzione del contratto (Art. 6.1.b)", "Email, nome visualizzato, avatar, paese, lingua"],
                ["Pubblicazione e ritiro oggetti", "Esecuzione del contratto (Art. 6.1.b)", "Descrizioni, immagini, posizione, messaggi chat"],
                ["Acquisto Key e abbonamento Premium", "Esecuzione del contratto (Art. 6.1.b)", "ID transazione, importi, stato abbonamento"],
                ["Moderazione contenuti (AI)", "Legittimo interesse (Art. 6.1.f)", "Titoli, descrizioni, immagini, messaggi chat"],
                ["Geolocalizzazione per oggetti vicini", "Consenso (Art. 6.1.a)", "Coordinate GPS del dispositivo"],
                ["Notifiche push", "Consenso (Art. 6.1.a)", "Token dispositivo, preferenze notifiche"],
                ["Classifica e reputazione", "Esecuzione del contratto (Art. 6.1.b)", "Punti, scambi completati, area urbana"],
                ["Prevenzione frodi e abusi", "Legittimo interesse (Art. 6.1.f)", "Pattern di attività, info dispositivo"],
                ["Conformità fiscale e legale", "Obbligo legale (Art. 6.1.c)", "Record transazioni, fatture"],
              ]}
            />
          </SubSection>
          <SubSection title="2.2 Minimizzazione dei Dati">
            <p>La piattaforma applica i principi di minimizzazione dei dati:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Dati di posizione:</strong> le coordinate GPS esatte non sono mai espubbliche. Le posizioni degli oggetti sono sfocate con un offset stabile di 300–500 m. Le coordinate esatte sono in una tabella separata accessibile solo via service-role.</li>
              <li><strong>Dati di pagamento:</strong> i dati completi della carta non sono memorizzati da RE-KEY. Stripe gestisce tutti i dati di pagamento.</li>
              <li><strong>Messaggi chat:</strong> conservati solo per la durata dello scambio e cancellati con l'account.</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="3. Valutazione dei Rischi">
          <SubSection title="3.1 Attività ad Alto Rischio">
            <Table
              headers={["Rischio", "Descrizione", "Probabilità", "Gravità", "Mitigazione"]}
              rows={[
                ["Tracciamento geolocalizzazione", "La raccolta di coordinate GPS precise potrebbe rivelare movimenti e domicilio", "Media", "Alta", "Consenso obbligatorio; coordinate esatte mai pubbliche; offset 300–500 m"],
                ["Moderazione AI contenuti", "Trattamento automatico di contenuti con possibili falsi positivi/negativi", "Media", "Media", "Processo di ricorso umano; fail-open; decisioni loggate"],
                ["Profilazione (classifica)", "La classifica mensile crea un profilo di reputazione", "Bassa", "Media", "Punti solo su attività; nessuna inferenza sensibile; cancellazione account disponibile"],
                ["Dati di minori", "La piattaforma potrebbe essere usata da minori sotto l'età del consenso", "Media", "Alta", "Dichiarazione età alla registrazione; cancellazione dati disponibile"],
                ["Trasferimenti extra-UE", "Dati trattati da fornitori USA (Stripe, Google, Supabase)", "Alta", "Media", "Clausole Contrattuali Standard (SCC) e/o Data Privacy Framework (DPF)"],
                ["Violazione dati", "Accesso non autorizzato al database contenente dati personali", "Bassa", "Alta", "RLS su tutte le tabelle; accesso service-role limitato; crittografia a riposo"],
              ]}
            />
          </SubSection>
          <SubSection title="3.2 Rischi Residui">
            <p>Dopo l'applicazione delle misure di mitigazione, il rischio residuo è valutato <strong>DA BASSO A MEDIO</strong> per tutte le attività di trattamento. Il rischio residuo più elevato riguarda i trasferimenti extra-UE, mitigato da garanzie contrattuali (SCC/DPF).</p>
          </SubSection>
        </Section>

        <Section title="4. Misure Tecniche e Organizzative">
          <SubSection title="4.1 Misure di Sicurezza">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Crittografia in transito:</strong> tutte le comunicazioni via HTTPS/TLS 1.3</li>
              <li><strong>Crittografia a riposo:</strong> crittografia PostgreSQL di Supabase</li>
              <li><strong>Controllo accessi:</strong> Row-Level Security (RLS) su tutte le tabelle; accesso service-role limitato alle edge functions</li>
              <li><strong>Autenticazione:</strong> passwordless (magic link) + Google OAuth; nessuna password memorizzata</li>
              <li><strong>Sicurezza API:</strong> autenticazione JWT su tutte le edge functions; verifica firma webhook (Stripe HMAC)</li>
              <li><strong>Rate limiting:</strong> implementato sulle edge functions; gestione quota moderazione AI</li>
              <li><strong>Audit logging:</strong> tutte le decisioni di moderazione loggate; eventi di pagamento idempotenti</li>
            </ul>
          </SubSection>
          <SubSection title="4.2 Privacy by Design">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Gestione consensi:</strong> sistema di consenso granulare con persistenza localStorage e eventi real-time</li>
              <li><strong>Minimizzazione dati:</strong> solo i dati necessari raccolti; posizione esatta mai pubblica; dati di pagamento delegati a Stripe</li>
              <li><strong>Limitazione della finalità:</strong> ogni attività di trattamento mappata su una base giuridica specifica</li>
              <li><strong>Limitazione della conservazione:</strong> cleanup automatico via pg_cron; cancellazione account elimina tutti i dati</li>
              <li><strong>Trasparenza:</strong> Informativa Privacy e Termini di Servizio disponibili in-app; banner consensi con controlli granulari</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="5. Conclusioni">
          <p>La DPIA conclude che le operazioni di trattamento effettuate da RE-KEY, con le misure tecniche e organizzate descritte, presentano un <strong>rischio residuo da basso a medio</strong> per i diritti e le libertà degli interessati.</p>
          <p>I principali rischi identificati riguardano:</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Trattamento dati di geolocalizzazione (mitigato da consenso e sfocatura)</li>
            <li>Moderazione AI dei contenuti (mitigata da ricorso umano e design fail-open)</li>
            <li>Trasferimenti extra-UE (mitigati da SCC e DPA)</li>
          </ol>
          <p><strong>Raccomandazione:</strong> questa DPIA deve essere rivista e aggiornata in caso di cambiamenti significativi nelle attività di trattamento, nella tecnologia o nella normativa applicabile.</p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          Vedi anche l'<Link to="/privacy" className="underline hover:text-foreground">Informativa sulla privacy</Link> e i <Link to="/terms" className="underline hover:text-foreground">Termini di Servizio</Link>.
        </p>
      </main>
    </div>
  );
}
