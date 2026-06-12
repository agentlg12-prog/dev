import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import { useI18n } from "@/i18n/I18nContext";

// Conditions d'utilisation — Français (DSA art. 14 + protection du consommateur pour Key/Premium)
// ⚠️ AVANT LE LANCEMENT : faire valider par un avocat et compléter [À COMPLÉTER].
const LEGAL_ENTITY = "[À COMPLÉTER : raison sociale et adresse de l'exploitant]";
const CONTACT_EMAIL = "support@re-key.app";
const LAST_UPDATED = "5 juin 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const TermsFR = () => {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Retour à l'accueil
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Conditions d'utilisation</h1>
          <p className="text-sm text-muted-foreground mt-1">Dernière mise à jour : {LAST_UPDATED}</p>
        </div>

        <Section title="1. Le service et l'exploitant">
          <p>
            RE-KEY est une plateforme qui permet aux utilisateurs de donner et de récupérer des objets entre particuliers. Le
            service est exploité par {LEGAL_ENTITY}. Pour nous contacter :{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Compte et âge minimum">
          <p>
            Pour utiliser RE-KEY, tu dois créer un compte et avoir au moins l'âge du consentement numérique dans ton pays
            (14 ans en Italie et en Espagne, 15 en France, 16 en Allemagne, 13 au Royaume-Uni). Tu es responsable de
            l'exactitude des données fournies et de la sécurité de ton accès.
          </p>
        </Section>

        <Section title="3. Règles de contenu et modération">
          <p>
            Il est interdit de publier des contenus illégaux ou inappropriés, y compris (à titre d'exemple) des armes, des
            drogues, des biens volés ou contrefaits, des matières dangereuses, des contenus pour adultes, des contenus
            haineux ou des données personnelles de tiers. Les annonces et messages sont soumis à une <strong>modération
            automatisée par intelligence artificielle</strong> et peuvent être bloqués. Nous pouvons supprimer des contenus,
            restreindre ou suspendre des comptes qui violent ces conditions.
          </p>
        </Section>

        <Section title="4. Motivation des décisions et réclamations">
          <p>
            Lorsque nous bloquons un contenu ou restreignons un compte, nous fournissons une motivation. Tu peux demander
            une révision de la décision, avec intervention humaine, via la section{" "}
            <Link to="/appeals" className="underline hover:text-foreground">Recours</Link>.
            Tu peux également nous signaler des contenus que tu juges illégaux en écrivant à{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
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
            Les Keys sont achetées en euros via Stripe. Avant l'achat, le prix total, la quantité et les conditions te sont
            indiqués. S'agissant de contenu numérique fourni immédiatement, en consentant à l'exécution immédiate{" "}
            <strong>tu renonces à ton droit de rétractation de 14 jours</strong> sur les Keys déjà utilisées.
          </p>
        </Section>

        <Section title="6. Abonnement Premium">
          <p>
            L'abonnement Premium coûte 4,99 €/mois et <strong>se renouvelle automatiquement</strong> chaque mois jusqu'à
            résiliation. Tu peux résilier à tout moment depuis le portail de gestion des abonnements : la résiliation prend
            effet à la fin de la période déjà payée. Le prix et la date de renouvellement sont indiqués dans l'app.
          </p>
        </Section>

        <Section title="7. Classement et prix">
          <p>
            Le classement mensuel attribue des prix en Keys sur la base du mérite (qualité et quantité des échanges
            complétés). Le règlement du classement, avec critères, période et prix, est mis à disposition dans l'app. La
            participation ne nécessite pas l'achat de Keys.
          </p>
        </Section>

        <Section title="8. Responsabilité">
          <p>
            RE-KEY met en relation les utilisateurs mais n'est pas partie aux échanges entre eux et ne garantit pas l'état
            des objets. Les échanges se font sous la responsabilité des utilisateurs impliqués, qui s'engagent à se comporter
            de manière licite et correcte.
          </p>
        </Section>

        <Section title="9. Droit applicable et modifications">
          <p>
            Sous réserve des dispositions impératives de protection du consommateur, les présentes conditions sont régies
            par le droit italien. Nous pouvons mettre à jour ces conditions : en cas de modifications substantielles, nous
            t'en informerons dans l'app.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
            Voir aussi la <Link to="/privacy" className="underline hover:text-foreground">Politique de confidentialité</Link>.
        </p>
      </main>
    </div>
  );
};

export default TermsFR;
