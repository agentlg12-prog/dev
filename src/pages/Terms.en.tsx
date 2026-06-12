import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";
import { useI18n } from "@/i18n/I18nContext";

// Terms of Service — English (DSA Art. 14 + consumer protection for Key/Premium)
// ⚠️ BEFORE GO-LIVE: have validated by a legal and complete [TO COMPLETE] fields.
const LEGAL_ENTITY = "[TO COMPLETE: legal entity name and address]";
const CONTACT_EMAIL = "support@re-key.app";
const LAST_UPDATED = "5 June 2026";

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h2 className="text-lg font-semibold text-foreground">{title}</h2>
    <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">{children}</div>
  </section>
);

const TermsEN = () => {
  const { t } = useI18n();
  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Terms of Service</h1>
          <p className="text-sm text-muted-foreground mt-1">Last updated: {LAST_UPDATED}</p>
        </div>

        <Section title="1. The service and the operator">
          <p>
            RE-KEY is a platform that allows users to give away and collect items between private individuals. The service
            is operated by {LEGAL_ENTITY}. For contacts:{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. Account and minimum age">
          <p>
            To use RE-KEY you must create an account and be at least the digital consent age in your country (14 in Italy
            and Spain, 15 in France, 16 in Germany, 13 in the United Kingdom). You are responsible for the accuracy of the
            data provided and the security of your access.
          </p>
        </Section>

        <Section title="3. Content rules and moderation">
          <p>
            It is prohibited to publish illegal or inappropriate content, including (by way of example) weapons, drugs,
            stolen or counterfeit goods, hazardous materials, adult content, hate content or third-party personal data.
            Listings and messages are subject to <strong>automated moderation via artificial intelligence</strong> and may
            be blocked. We may remove content, restrict or suspend accounts that violate these terms.
          </p>
        </Section>

        <Section title="4. Statement of reasons and complaints">
          <p>
            When we block content or restrict an account we provide a statement of reasons. You can request a review of
            the decision, with human intervention, via the <Link to="/appeals" className="underline hover:text-foreground">Appeals</Link> section.
            You can also report content you believe to be illegal by writing to{" "}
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
            Keys are purchased in euros via Stripe. Before purchase you are shown the total price, quantity and conditions.
            As this is digital content delivered immediately, by consenting to immediate execution <strong>you waive your
            14-day withdrawal right</strong> on Keys already used.
          </p>
        </Section>

        <Section title="6. Premium subscription">
          <p>
            The Premium subscription costs €4.99/month and <strong>renews automatically</strong> each month until cancelled.
            You can cancel at any time from the subscription management portal: cancellation takes effect at the end of
            the period already paid. The price and renewal date are shown in the app.
          </p>
        </Section>

        <Section title="7. Leaderboard and prizes">
          <p>
            The monthly leaderboard awards prizes in Keys based on merit (quality and quantity of completed exchanges). The
            leaderboard regulations, with criteria, period and prizes, are made available in the app. Participation does not
            require the purchase of Keys.
          </p>
        </Section>

        <Section title="8. Liability">
          <p>
            RE-KEY connects users but is not a party to exchanges between them and does not guarantee the condition of
            items. Exchanges take place under the responsibility of the users involved, who agree to behave lawfully and
            correctly.
          </p>
        </Section>

        <Section title="9. Applicable law and changes">
          <p>
            Subject to mandatory consumer protection provisions, these terms are governed by Italian law. We may update
            these terms: in the event of material changes we will notify you in the app.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          See also the <Link to="/privacy" className="underline hover:text-foreground">Privacy Policy</Link>.
        </p>
      </main>
    </div>
  );
};

export default TermsEN;
