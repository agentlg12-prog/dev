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

export default function DPIA_FR() {
  useEffect(() => { window.scrollTo(0, 0); }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Retour à l'accueil
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Analyse d'Impact sur la Protection des Données (AIPD)</h1>
          <p className="text-sm text-muted-foreground mt-1">RE-KEY — Marketplace Zéro Déchet</p>
          <p className="text-xs text-muted-foreground mt-1">Version 1.0 — 9 juin 2026</p>
        </div>

        <Section title="1. Introduction">
          <p>
            Cette Analyse d'Impact sur la Protection des Données (AIPD) est réalisée conformément à l'Article 35 du Règlement (UE) 2016/679 (RGPD) pour les opérations de traitement effectuées par la plateforme RE-KEY.
          </p>
          <p>RE-KEY est un marché communautaire zéro déchet qui permet aux utilisateurs de donner et de récupérer des objets usagés. Le service est construit comme une application web et mobile avec l'architecture suivante :</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Frontend :</strong> React/TypeScript SPA, hébergé sur Cloudflare Pages</li>
            <li><strong>Backend :</strong> Supabase (PostgreSQL, Auth, Edge Functions, Storage, pg_cron)</li>
            <li><strong>Paiements :</strong> Stripe (checkout intégré, abonnements)</li>
            <li><strong>Modération IA :</strong> Google Gemini API</li>
            <li><strong>Géocodage :</strong> OpenStreetMap / Photon (proxied côté serveur)</li>
            <li><strong>Notifications Push :</strong> Firebase Cloud Messaging (FCM) / Apple Push Notification Service (APNs)</li>
            <li><strong>Email :</strong> Resend (emails transactionnels)</li>
          </ul>
        </Section>

        <Section title="2. Nécessité et Proportionnalité">
          <SubSection title="2.1 Licéité du Traitement (Art. 6 RGPD)">
            <Table
              headers={["Finalité", "Base Juridique", "Catégories de Données"]}
              rows={[
                ["Création et gestion de compte", "Exécution du contrat (Art. 6.1.b)", "Email, nom affiché, avatar, pays, langue"],
                ["Publication et récupération d'objets", "Exécution du contrat (Art. 6.1.b)", "Descriptions, images, localisation, messages chat"],
                ["Achat de Keys et abonnement Premium", "Exécution du contrat (Art. 6.1.b)", "ID transaction, montants, statut abonnement"],
                ["Modération de contenus (IA)", "Intérêt légitime (Art. 6.1.f)", "Titres, descriptions, images, messages chat"],
                ["Géolocalisation pour objets proches", "Consentement (Art. 6.1.a)", "Coordonnées GPS de l'appareil"],
                ["Notifications push", "Consentement (Art. 6.1.a)", "Tokens appareil, préférences notifications"],
                ["Classement et réputation", "Exécution du contrat (Art. 6.1.b)", "Points, échanges complétés, zone urbaine"],
                ["Prévention des fraudes et abus", "Intérêt légitime (Art. 6.1.f)", "Patterns d'activité, infos appareil"],
                ["Conformité fiscale et légale", "Obligation légale (Art. 6.1.c)", "Registres de transactions, factures"],
              ]}
            />
          </SubSection>
          <SubSection title="2.2 Minimisation des Données">
            <p>La plateforme applique les principes de minimisation des données :</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Données de localisation :</strong> les coordonnées GPS exactes ne sont jamais exposées publiquement. Les localisations des objets sont floutées avec un offset aléatoire stable de 300–500 m.</li>
              <li><strong>Données de paiement :</strong> les données complètes de la carte ne sont pas stockées par RE-KEY. Stripe gère toutes les données de paiement.</li>
              <li><strong>Messages chat :</strong> stockés uniquement pour la durée de l'échange et supprimés avec le compte.</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="3. Évaluation des Risques">
          <SubSection title="3.1 Activités à Haut Risque">
            <Table
              headers={["Risque", "Description", "Probabilité", "Gravité", "Atténuation"]}
              rows={[
                ["Suivi géolocalisation", "La collecte de coordonnées GPS précises pourrait révéler les mouvements et le domicile", "Moyenne", "Haute", "Consentement obligatoire; coordonnées exactes jamais publiques; 300–500 m flouté"],
                ["Modération IA contenus", "Traitement automatisé de contenus avec possibles faux positifs/négatifs", "Moyenne", "Moyenne", "Processus de recours humain; fail-open; toutes les decisions journalisées"],
                ["Profilage (classement)", "Le classement mensuel crée un profil de réputation", "Faible", "Moyenne", "Basé uniquement sur l'activité; pas d'inférences sensibles; suppression de compte disponible"],
                ["Données de mineurs", "La plateforme pourrait être utilisée par des mineurs sous l'âge du consentement numérique", "Moyenne", "Haute", "Déclaration d'âge à l'inscription; suppression de données disponible"],
                ["Transferts hors UE", "Données traitées par des prestataires US (Stripe, Google, Supabase)", "Haute", "Moyenne", "Clauses Contractuelles Types (CCT) et/ou Data Privacy Framework (DPF)"],
                ["Violation de données", "Accès non autorisé à la base de données des utilisateurs", "Faible", "Haute", "RLS sur toutes les tables; accès service-role restreint; chiffrement au repos"],
              ]}
            />
          </SubSection>
          <SubSection title="3.2 Risques Résiduels">
            <p>Après application des mesures d'atténuation, le niveau de risque résiduel est évalué de <strong>FAIBLE À MOYEN</strong> pour toutes les activités de traitement. Le risque résiduel le plus élevé concerne les transferts hors UE, atténué par des garanties contractuelles (CCT/DPA).</p>
          </SubSection>
        </Section>

        <Section title="4. Mesures Techniques et Organisationnelles">
          <SubSection title="4.1 Mesures de Sécurité">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Chiffrement en transit :</strong> toutes les communications via HTTPS/TLS 1.3</li>
              <li><strong>Chiffrement au repos :</strong> chiffrement PostgreSQL de Supabase au repos</li>
              <li><strong>Contrôle d'accès :</strong> Row-Level Security (RLS) sur toutes les tables; accès service-role restreint aux edge functions</li>
              <li><strong>Authentification :</strong> sans mot de passe (magic link) + Google OAuth; pas de stockage de mots de passe</li>
              <li><strong>Sécurité API :</strong> authentification JWT sur toutes les edge functions; vérification de signature webhook (Stripe HMAC)</li>
              <li><strong>Rate limiting :</strong> implémenté sur les edge functions; gestion du quota de modération IA</li>
              <li><strong>Journalisation d'audit :</strong> toutes les décisions de modération journalisées; événements de paiement idempotents</li>
            </ul>
          </SubSection>
          <SubSection title="4.2 Protection de la Vie Privée dès la Conception">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Gestion des consentements :</strong> système de consentement granulaire avec persistance localStorage et événements temps réel</li>
              <li><strong>Minimisation des données :</strong> seules les données nécessaires sont collectées; localisation exacte jamais publique; données de paiement déléguées à Stripe</li>
              <li><strong>Limitation de la finalité :</strong> chaque activité de traitement mappée à une base juridique spécifique</li>
              <li><strong>Limitation du stockage :</strong> nettoyage automatique via pg_cron; suppression de compte purge toutes les données</li>
              <li><strong>Transparence :</strong> Politique de confidentialité et Conditions d'utilisation disponibles dans l'app; bannière de consentement avec contrôles granulaires</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="5. Conclusions">
          <p>L'AIPD conclut que les opérations de traitement effectuées par RE-KEY, avec les mesures techniques et organisationnelles décrites, présentent un <strong>risque résiduel de faible à moyen</strong> pour les droits et libertés des personnes concernées.</p>
          <p>Les principaux risques identifiés concernent :</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Traitement des données de géolocalisation (atténué par consentement et floutage)</li>
            <li>Modération IA des contenus (atténué par recours humain et conception fail-open)</li>
            <li>Transferts hors UE (atténué par CCT et DPA)</li>
          </ol>
          <p><strong>Recommandation :</strong> cette AIPD doit être révisée et mise à jour en cas de changements significatifs dans les activités de traitement, la technologie ou la législation applicable.</p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
            Voir aussi la <Link to="/privacy" className="underline hover:text-foreground">Politique de confidentialité</Link> et les <Link to="/terms" className="underline hover:text-foreground">Conditions d'utilisation</Link>.
        </p>
      </main>
    </div>
  );
}
