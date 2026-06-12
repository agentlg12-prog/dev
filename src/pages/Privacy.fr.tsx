import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";

// Politique de confidentialité — Français (RGPD art. 13-14)
// ⚠️ AVANT LE LANCEMENT : faire valider par un avocat/DPO et compléter les zones [À COMPLÉTER].
const LEGAL_ENTITY = "[À COMPLÉTER : raison sociale et adresse du responsable]";
const CONTACT_EMAIL = "privacy@re-key.app";
const LAST_UPDATED = "5 juin 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const PrivacyFR = () => {
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Retour à l'accueil
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Politique de confidentialité</h1>
          <p className="text-sm text-muted-foreground mt-1">Dernière mise à jour : {LAST_UPDATED}</p>
        </div>

        <Section title="1. Responsable du traitement">
          <p>
            Le responsable du traitement des données personnelles collectées via l'application et le site RE-KEY est {LEGAL_ENTITY}.
            pour toute demande relative à vos données, vous pouvez écrire à{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Données que nous traitons">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Compte</strong>: adresse e-mail et, si vous vous connectez avec Google, l'identifiant du compte Google ; nom affiché, ville/pays, langue, avatar.</li>
            <li><strong>Localisation</strong>: position de l'appareil (uniquement avec votre consentement) pour vous montrer les objets à proximité ; l'adresse/zone indiquée pour les objets que vous publiez.</li>
            <li><strong>Objets et activité</strong>: annonces publiées, objets déverrouillés, favoris, questions, score de réputation et position au classement.</li>
            <li><strong>Paiements</strong>: pour l'achat de Keys et l'abonnement Premium, les données de paiement sont gérées par Stripe ; nous stockons les identifiants de transaction/client, les montants et le statut, pas les données complètes de la carte.</li>
            <li><strong>Communications</strong>: messages de chat échangés avec l'autre partie d'un échange.</li>
            <li><strong>Modération</strong>: textes et images des annonces et messages analysés pour la modération, et le résultat de la décision.</li>
            <li><strong>Notifications</strong>: tokens de l'appareil pour les notifications push (si vous y consentez) et préférences e-mail.</li>
            <li><strong>Données techniques</strong>: données strictement nécessaires au fonctionnement (session de connexion, langue, thème, préférences de consentement).</li>
          </ul>
        </Section>

        <Section title="3. Finalités et bases juridiques">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Prestation du service</strong> (compte, échanges, paiements, abonnement) — exécution du contrat, art. 6.1.b RGPD.</li>
            <li><strong>Géolocalisation précise, notifications push, stockage non essentiel</strong> — consentement, art. 6.1.a RGPD (révocable à tout moment).</li>
            <li><strong>Anti-fraude, anti-abus et modération des contenus</strong> — intérêt légitime, art. 6.1.f RGPD.</li>
            <li><strong>Obligations fiscales et demandes des autorités</strong> — obligation légale, art. 6.1.c RGPD.</li>
          </ul>
        </Section>

        <Section title="4. Destinataires et sous-traitants">
          <p>Pour fournir le service, nous faisons appel à des fournisseurs qui traitent des données pour notre compte :</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Supabase</strong> — base de données, authentification, stockage et fonctions de l'application.</li>
            <li><strong>Stripe</strong> — traitement des paiements et abonnements.</li>
            <li><strong>Google (Gemini)</strong> — modération automatique des contenus.</li>
            <li><strong>OpenStreetMap / services de géocodage</strong> — conversion d'adresses en coordonnées pour la carte.</li>
            <li><strong>Apple / Google</strong> — acheminement des notifications push (APNs/FCM).</li>
          </ul>
        </Section>

        <Section title="5. Transferts hors UE">
          <p>
            Certains fournisseurs (p. ex. Stripe, Google) peuvent traiter des données en dehors de l'Union européenne. Dans
            ces cas, le transfert s'effectue sur la base de garanties appropriées (Clauses Contractuelles Types et/ou Data
            Privacy Framework). Vous pouvez demander plus de détails aux contacts ci-dessus.
          </p>
        </Section>

        <Section title="6. Durées de conservation">
          <p>
            Nous conservons les données pendant la durée nécessaire aux finalités pour lesquelles elles ont été collectées :
            les données du compte tant que le profil reste actif ; les messages et journaux de modération pendant la durée
            nécessaire à la sécurité du service et aux obligations ; les données de paiement pour les obligations fiscales.
            Lors de la suppression du compte, vos données sont supprimées, sauf si la loi nous oblige à les conserver.
          </p>
        </Section>

        <Section title="7. Modération automatisée des contenus">
          <p>
            Les annonces et messages sont analysés par un système d'intelligence artificielle pour détecter les contenus
            illégaux ou inappropriés et peuvent être bloqués automatiquement. Tu as le droit d'obtenir une intervention
            humaine, d'exprimer ton opinion et de contester la décision via la section <strong>Recours</strong>.
          </p>
        </Section>

        <Section title="8. Mineurs">
          <p>
            Le service n'est pas destiné aux mineurs en dessous de l'âge du consentement numérique prévu dans leur pays
            (14 ans en Italie et en Espagne, 15 en France, 16 en Allemagne, 13 au Royaume-Uni). Toute personne en dessous
            de cet âge ne doit pas s'inscrire.
          </p>
        </Section>

        <Section title="9. Tes droits">
          <p>
            Tu as le droit d'accès, de rectification, d'effacement, de limitation, d'opposition et de portabilité, et de
            retirer ton consentement à tout moment. Tu peux supprimer ton compte et toutes les données associées depuis la
            section Profil, ou nous écrire à <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
            Tu as également le droit de déposer une plainte auprès de l'autorité de contrôle compétente (en France, la CNIL).
          </p>
        </Section>

        <Section title="10. Modifications de cette politique">
          <p>
            Nous pouvons mettre à jour cette politique de temps à autre. En cas de modifications substantielles, nous
            t'informerons via l'application. La date en haut indique la dernière mise à jour.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
            Voir aussi les <Link to="/terms" className="underline hover:text-foreground">Conditions d'utilisation</Link>.
        </p>
      </main>
    </div>
  );
};

export default PrivacyFR;
