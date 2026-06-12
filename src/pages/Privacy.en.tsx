import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import Header from "@/components/Header";

// Privacy Policy — English (GDPR Art. 13-14)
// Localized version of the Italian primary text.
//
// ⚠️ BEFORE GO-LIVE: have validated by a legal/DPO and complete [TO COMPLETE] fields.
const LEGAL_ENTITY = "[TO COMPLETE: legal entity name and address]";
const CONTACT_EMAIL = "privacy@re-key.app";
const LAST_UPDATED = "5 June 2026";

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
          Back to home
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Privacy Policy</h1>
          <p className="text-sm text-muted-foreground mt-1">Last updated: {LAST_UPDATED}</p>
        </div>

        <Section title="1. Data Controller">
          <p>
            The data controller for personal data collected via the RE-KEY app and website is {LEGAL_ENTITY}.
            For any request regarding your data, you can write to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
          </p>
        </Section>

        <Section title="2. What data we process">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Account</strong>: email address and, if you sign in with Google, the Google account identifier; display name, city/country, language, avatar.</li>
            <li><strong>Location</strong>: device location (only with your consent) to show you nearby items; the address/area indicated for items you publish.</li>
            <li><strong>Items and activity</strong>: published listings, unlocked items, favourites, questions, reputation score and leaderboard position.</li>
            <li><strong>Payments</strong>: for Key purchases and the Premium subscription, payment data is handled by Stripe; we store transaction/customer IDs, amounts and status, not full card details.</li>
            <li><strong>Communications</strong>: chat messages exchanged with the other party of an exchange.</li>
            <li><strong>Moderation</strong>: text and images of listings and messages analysed for moderation, and the outcome of the decision.</li>
            <li><strong>Notifications</strong>: device tokens for push notifications (if you consent) and email preferences.</li>
            <li><strong>Technical data</strong>: data strictly necessary for operation (login session, language, theme, consent preferences).</li>
          </ul>
        </Section>

        <Section title="3. Purposes and legal bases">
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Service delivery</strong> (account, exchanges, payments, subscription) — contract performance, Art. 6.1.b GDPR.</li>
            <li><strong>Precise geolocation, push notifications, non-essential storage</strong> — consent, Art. 6.1.a GDPR (revocable at any time).</li>
            <li><strong>Anti-fraud, anti-abuse and content moderation</strong> — legitimate interest, Art. 6.1.f GDPR.</li>
            <li><strong>Tax compliance and authority requests</strong> — legal obligation, Art. 6.1.c GDPR.</li>
          </ul>
        </Section>

        <Section title="4. Recipients and data processors">
          <p>To provide the service we rely on suppliers who process data on our behalf:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Supabase</strong> — database, authentication, storage and application functions.</li>
            <li><strong>Stripe</strong> — payment processing and subscriptions.</li>
            <li><strong>Google (Gemini)</strong> — automatic content moderation.</li>
            <li><strong>OpenStreetMap / geocoding services</strong> — converting addresses to coordinates for the map.</li>
            <li><strong>Apple / Google</strong> — push notification routing (APNs/FCM).</li>
          </ul>
        </Section>

        <Section title="5. Extra-EU transfers">
          <p>
            Some suppliers (e.g. Stripe, Google) may process data outside the European Union. In such cases,
            the transfer takes place on the basis of appropriate safeguards (Standard Contractual Clauses and/or Data Privacy
            Framework). You can request further details from the contacts above.
          </p>
        </Section>

        <Section title="6. Retention periods">
          <p>
            We retain data for the period necessary for the purposes for which it was collected: account data for as long
            as the profile remains active; messages and moderation logs for the period necessary for service security and
            compliance; payment data for tax obligations. Upon account deletion your data is deleted, except where the law
            requires us to retain it.
          </p>
        </Section>

        <Section title="7. Automated content moderation">
          <p>
            Listings and messages are analysed by an artificial intelligence system to detect illegal or inappropriate
            content and may be blocked automatically. You have the right to obtain human intervention, express your opinion
            and challenge the decision via the <strong>Appeals</strong> section.
          </p>
        </Section>

        <Section title="8. Minors">
          <p>
            The service is not intended for minors below the digital consent age in their country (14 in Italy and Spain,
            15 in France, 16 in Germany, 13 in the United Kingdom). Anyone below that age should not register.
          </p>
        </Section>

        <Section title="9. Your rights">
          <p>
            You have the right of access, rectification, erasure, restriction, objection and portability, and to withdraw
            consent at any time. You can delete your account and all associated data from the Profile section, or write to us
            at <a href={`mailto:${CONTACT_EMAIL}`} className="underline hover:text-foreground">{CONTACT_EMAIL}</a>.
            You also have the right to lodge a complaint with the competent supervisory authority (in the UK, the Information
            Commissioner's Office).
          </p>
        </Section>

        <Section title="10. Changes to this policy">
          <p>
            We may update this policy from time to time. In the event of material changes we will notify you via the app.
            The date at the top indicates the last update.
          </p>
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          See also the <Link to="/terms" className="underline hover:text-foreground">Terms of Service</Link>.
        </p>
      </main>
    </div>
  );
};

export default Privacy;
