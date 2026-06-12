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

export default function DPIA() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        <Link to="/" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="w-4 h-4" />
          Back to home
        </Link>

        <div>
          <h1 className="text-2xl font-bold text-foreground">Data Protection Impact Assessment (DPIA)</h1>
          <p className="text-sm text-muted-foreground mt-1">RE-KEY — Zero Waste Marketplace</p>
          <p className="text-xs text-muted-foreground mt-1">Version 1.0 — 9 June 2026</p>
        </div>

        <Section title="1. Introduction">
          <p>
            This Data Protection Impact Assessment (DPIA) is carried out pursuant to Article 35 of the General Data Protection Regulation (EU) 2016/679 (GDPR) for the processing operations performed by the RE-KEY platform.
          </p>
          <p>RE-KEY is a zero-waste community marketplace that enables users to give away and collect unused items. The service is built as a web and mobile application with the following architecture:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Frontend:</strong> React/TypeScript SPA, hosted on Cloudflare Pages</li>
            <li><strong>Backend:</strong> Supabase (PostgreSQL, Auth, Edge Functions, Storage, pg_cron)</li>
            <li><strong>Payments:</strong> Stripe (embedded checkout, subscriptions)</li>
            <li><strong>AI Moderation:</strong> Google Gemini API</li>
            <li><strong>Geocoding:</strong> OpenStreetMap / Photon (proxied server-side)</li>
            <li><strong>Push Notifications:</strong> Firebase Cloud Messaging (FCM) / Apple Push Notification Service (APNs)</li>
            <li><strong>Email:</strong> Resend (transactional authentication emails)</li>
          </ul>
        </Section>

        <Section title="2. Necessity and Proportionality Assessment">
          <SubSection title="2.1 Lawfulness of Processing (Art. 6 GDPR)">
            <Table
              headers={["Purpose", "Legal Basis", "Categories of Data"]}
              rows={[
                ["Account creation and management", "Contract performance (Art. 6.1.b)", "Email, display name, avatar, country, language"],
                ["Item publishing and claiming", "Contract performance (Art. 6.1.b)", "Item descriptions, images, location data, chat messages"],
                ["Key purchases and Premium subscription", "Contract performance (Art. 6.1.b)", "Transaction IDs, amounts, subscription status (via Stripe)"],
                ["Content moderation (AI)", "Legitimate interest (Art. 6.1.f)", "Item titles, descriptions, images, chat messages"],
                ["Geolocation for nearby items", "Consent (Art. 6.1.a)", "Device GPS coordinates"],
                ["Push notifications", "Consent (Art. 6.1.a)", "Device tokens, notification preferences"],
                ["Leaderboard and reputation", "Contract performance (Art. 6.1.b)", "Points, completed exchanges, urban area"],
                ["Fraud prevention and abuse detection", "Legitimate interest (Art. 6.1.f)", "User activity patterns, device information"],
                ["Tax and legal compliance", "Legal obligation (Art. 6.1.c)", "Transaction records, invoices"],
              ]}
            />
          </SubSection>

          <SubSection title="2.2 Data Minimisation">
            <p>The platform applies data minimisation principles:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Location data:</strong> Exact GPS coordinates are never exposed publicly. Item locations are fuzzed with a stable random offset of 300–500 m. Exact coordinates are stored in a separate <code>item_locations</code> table accessible only via service-role and revealed only to the item owner and active claimer for pickup coordination.</li>
              <li><strong>Address data:</strong> The public <code>items.address</code> field contains only a zone/neighbourhood label (e.g., "Milano, zona Navigli"). Full street addresses are stored in <code>item_locations.full_address</code> (service-role only) and revealed only when the owner explicitly shares them with a claimer.</li>
              <li><strong>Payment data:</strong> Full card details are never stored by RE-KEY. Stripe handles all payment data; RE-KEY stores only transaction references, amounts, and customer IDs.</li>
              <li><strong>Chat messages:</strong> Stored only for the duration of the exchange and deleted when the account is deleted.</li>
              <li><strong>Moderation data:</strong> AI moderation decisions are logged with the decision, category, and latency but not the full content after processing.</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="3. Risk Assessment">
          <SubSection title="3.1 High-Risk Processing Activities">
            <Table
              headers={["Risk", "Description", "Likelihood", "Severity", "Mitigation"]}
              rows={[
                ["Geolocation tracking", "Collection of precise device GPS coordinates could reveal user movements and home address", "Medium", "High", "Consent-gated; exact coords never public; fuzzed 300–500 m; service-role only"],
                ["AI content moderation", "Automated processing of user-generated content with potential for false positives/negatives", "Medium", "Medium", "Human appeal process; fail-open on infra error; all decisions logged"],
                ["Profiling (leaderboard)", "Monthly leaderboard creates a reputation profile based on user activity", "Low", "Medium", "Activity-based only; no sensitive inferences; account deletion available"],
                ["Children's data", "Platform could be used by minors below digital consent age", "Medium", "High", "Age declaration at signup; data deletion available"],
                ["Cross-border transfers", "Data processed by US-based providers (Stripe, Google, Supabase)", "High", "Medium", "Standard Contractual Clauses (SCCs) and/or Data Privacy Framework (DPF)"],
                ["Data breach", "Unauthorized access to user database containing PII", "Low", "High", "RLS on all tables; service-role restricted; encrypted at rest"],
                ["Push notification hijack", "Malicious actor could send phishing notifications", "Low", "Medium", "System-generated content only; no user-controlled links"],
                ["Payment fraud", "Unauthorized purchases or subscription abuse", "Low", "Medium", "Stripe fraud detection; idempotency keys; webhook signature verification"],
              ]}
            />
          </SubSection>

          <SubSection title="3.2 Residual Risks">
            <p>After mitigation measures are applied, the residual risk level is assessed as <strong>LOW to MEDIUM</strong> for all processing activities. The highest residual risk relates to cross-border data transfers, which is mitigated by contractual safeguards (SCCs/DPF) but cannot be eliminated entirely.</p>
          </SubSection>
        </Section>

        <Section title="4. Data Flows">
          <SubSection title="4.1 Data Subjects">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Registered users</strong> (publishers, claimers, premium subscribers)</li>
              <li><strong>Anonymous visitors</strong> (browse-only, no account)</li>
            </ul>
          </SubSection>

          <SubSection title="4.2 Categories of Personal Data">
            <Table
              headers={["Category", "Data Elements", "Storage Location", "Retention"]}
              rows={[
                ["Identity", "Email, display name, avatar URL", "user_profiles (Supabase)", "Until account deletion"],
                ["Authentication", "Auth tokens, OAuth identifiers", "auth.users (Supabase Auth)", "Until account deletion"],
                ["Location", "Fuzzed coords (public), exact coords (private)", "items (fuzzed), item_locations (exact)", "Until item/account deletion"],
                ["Financial", "Transaction refs, amounts, subscription status", "subscriptions, user_tokens, token_burns", "10 years (tax obligations)"],
                ["Content", "Titles, descriptions, images, chat messages", "items, messages, item_images storage", "Until account deletion"],
                ["Moderation", "Decision logs, categories, reasons", "moderation_decisions", "1 year"],
                ["Consent", "Consent choices, timestamps", "localStorage (client-side)", "Until withdrawn or deletion"],
                ["Device", "Push tokens, platform", "device_tokens", "Until logout or deletion"],
                ["Notifications", "Content, read status", "notifications", "90 days"],
              ]}
            />
          </SubSection>

          <SubSection title="4.3 Data Processors (Sub-processors)">
            <Table
              headers={["Processor", "Purpose", "Location", "Safeguards"]}
              rows={[
                ["Supabase Inc.", "Database, Auth, Storage, Edge Functions", "US", "SCCs, DPA"],
                ["Stripe Inc.", "Payment processing, subscriptions", "US", "SCCs, PCI-DSS, DPA"],
                ["Google LLC (Gemini)", "AI content moderation", "US", "SCCs, DPA"],
                ["Google LLC (FCM)", "Android push notifications", "US", "SCCs, DPA"],
                ["Apple Inc. (APNs)", "iOS push notifications", "US", "SCCs, DPA"],
                ["OpenStreetMap Foundation", "Geocoding (server-proxied)", "EU", "No PII transmitted"],
                ["Cloudflare Inc.", "CDN, Pages hosting, DNS", "US", "SCCs, DPA"],
                ["Resend Inc.", "Transactional email delivery", "US", "SCCs, DPA"],
              ]}
            />
          </SubSection>
        </Section>

        <Section title="5. Technical and Organisational Measures">
          <SubSection title="5.1 Security Measures">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Encryption in transit:</strong> All communications via HTTPS/TLS 1.3</li>
              <li><strong>Encryption at rest:</strong> Supabase PostgreSQL encryption at rest</li>
              <li><strong>Access control:</strong> Row-Level Security (RLS) on all database tables; service-role access restricted to edge functions</li>
              <li><strong>Authentication:</strong> Passwordless (magic link) + Google OAuth; no password storage</li>
              <li><strong>API security:</strong> JWT-based authentication on all edge functions; webhook signature verification (Stripe HMAC)</li>
              <li><strong>Input validation:</strong> Server-side validation on all edge functions; price IDs validated against allowlist</li>
              <li><strong>Rate limiting:</strong> Implemented on email sending; AI moderation quota management</li>
              <li><strong>Audit logging:</strong> All moderation decisions logged; payment events idempotent; cron job run details recorded</li>
            </ul>
          </SubSection>

          <SubSection title="5.2 Privacy by Design">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Consent management:</strong> Granular consent system with localStorage persistence and real-time events</li>
              <li><strong>Data minimisation:</strong> Only necessary data collected; exact location never public; payment data delegated to Stripe</li>
              <li><strong>Purpose limitation:</strong> Each processing activity mapped to a specific legal basis</li>
              <li><strong>Storage limitation:</strong> Automated cleanup via pg_cron; account deletion purges all user data</li>
              <li><strong>Transparency:</strong> Privacy Policy and Terms of Service available in-app; consent banner with granular controls</li>
            </ul>
          </SubSection>

          <SubSection title="5.3 Data Subject Rights">
            <Table
              headers={["Right", "Implementation"]}
              rows={[
                ["Access (Art. 15)", "User data export via export-user-data edge function (JSON download)"],
                ["Rectification (Art. 16)", "Profile editing in-app; display name, country, avatar"],
                ["Erasure (Art. 17)", "Account deletion in-app via delete-user_data RPC; cascading deletion"],
                ["Restriction (Art. 18)", "Account suspension (ban) mechanism"],
                ["Portability (Art. 20)", "Data export in JSON format"],
                ["Objection (Art. 21)", "Consent withdrawal via consent banner; opt-out of notifications"],
                ["Automated decision-making (Art. 22)", "AI moderation with human appeal process; statement of reasons provided"],
              ]}
            />
          </SubSection>
        </Section>

        <Section title="6. AI Moderation Specific Assessment">
          <SubSection title="6.1 Nature of Processing">
            <p>RE-KEY uses Google Gemini (AI model) to automatically moderate user-generated content (item titles, descriptions, images, and chat messages) to detect illegal or inappropriate content.</p>
          </SubSection>
          <SubSection title="6.2 Categories of Content Flagged">
            <ul className="list-disc pl-5 space-y-1">
              <li>Weapons, firearms, ammunition</li>
              <li>Drugs, narcotics, drug paraphernalia</li>
              <li>Stolen goods, counterfeit products</li>
              <li>Hazardous materials</li>
              <li>Protected wildlife products</li>
              <li>Adult content, pornography, nudity</li>
              <li>Graphic violence, gore</li>
              <li>Hate symbols, racist content</li>
              <li>Personal data exposure (ID cards, license plates, minors' faces)</li>
            </ul>
          </SubSection>
          <SubSection title="6.3 Safeguards">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Human oversight:</strong> Users can appeal moderation decisions through the Appeals system with guaranteed human review</li>
              <li><strong>Transparency:</strong> Users are informed that AI moderation is used (Privacy Policy, Terms of Service)</li>
              <li><strong>Proportionality:</strong> Only item titles, descriptions, and images are processed; no behavioural profiling</li>
              <li><strong>Fail-open:</strong> System fails open on infrastructure errors to avoid blocking legitimate content</li>
              <li><strong>Logging:</strong> All moderation decisions logged with category, reason, latency, and model version</li>
              <li><strong>Right to explanation:</strong> Users receive a reason for each moderation decision</li>
            </ul>
          </SubSection>
          <SubSection title="6.4 Risks Specific to AI Moderation">
            <Table
              headers={["Risk", "Mitigation"]}
              rows={[
                ["False positives (legitimate content blocked)", "Appeal process with human review; fail-open on errors"],
                ["False negatives (inappropriate content passes)", "Community reporting; periodic model evaluation"],
                ["Bias in moderation", "Regular review of moderation decisions; model updates"],
                ["Over-blocking", "Narrow rejection categories; reasonable interpretation (context-aware)"],
              ]}
            />
          </SubSection>
        </Section>

        <Section title="7. Geolocation Specific Assessment">
          <SubSection title="7.1 Nature of Processing">
            <p>RE-KEY collects device GPS coordinates to show nearby items and determine the user's urban area for leaderboard purposes.</p>
          </SubSection>
          <SubSection title="7.2 Safeguards">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Consent required:</strong> Geolocation is only accessed after explicit user consent (ePrivacy Art. 5(3))</li>
              <li><strong>Fuzzing:</strong> Exact coordinates are never exposed publicly. A stable random offset of 300–500 m is applied</li>
              <li><strong>Server-side processing:</strong> Geocoding is performed server-side; no direct browser-to-Nominatim calls</li>
              <li><strong>Minimal collection:</strong> Only collected when user actively requests location-based features</li>
              <li><strong>Withdrawable:</strong> Consent can be withdrawn at any time via the consent management interface</li>
            </ul>
          </SubSection>
        </Section>

        <Section title="8. Cross-Border Data Transfers">
          <SubSection title="8.1 Transfer Mechanisms">
            <p>All transfers of personal data to processors outside the European Economic Area (EEA) are covered by:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Standard Contractual Clauses (SCCs):</strong> EU Commission-approved contractual clauses for each processor</li>
              <li><strong>Data Privacy Framework (DPF):</strong> Where applicable for US-based processors</li>
              <li><strong>Data Processing Agreements (DPAs):</strong> Signed with all sub-processors</li>
            </ul>
          </SubSection>
          <SubSection title="8.2 Transfer Impact Assessment">
            <p>A Transfer Impact Assessment (TIA) has been conducted for each US-based processor. The assessment concludes that US law (FISA Section 702, EO 12333) could theoretically allow government access to data. Technical measures (encryption, access controls) and contractual measures (SCCs, DPAs) limit the risk. The residual risk is acceptable given the nature of the data processed.</p>
          </SubSection>
        </Section>

        <Section title="9. Data Breach Response">
          <SubSection title="9.1 Detection">
            <ul className="list-disc pl-5 space-y-1">
              <li>Supabase audit logs for database access</li>
              <li>Edge function error logging</li>
              <li>Cron job failure monitoring</li>
            </ul>
          </SubSection>
          <SubSection title="9.2 Notification">
            <ul className="list-disc pl-5 space-y-1">
              <li><strong>Supervisory authority:</strong> Within 72 hours of becoming aware of a breach (Art. 33 GDPR)</li>
              <li><strong>Data subjects:</strong> Without undue delay if high risk to rights and freedoms (Art. 34 GDPR)</li>
            </ul>
          </SubSection>
          <SubSection title="9.3 Response Procedure">
            <ol className="list-decimal pl-5 space-y-1">
              <li>Identify and contain the breach</li>
              <li>Assess the scope and severity</li>
              <li>Notify the Data Controller</li>
              <li>Document the breach in the breach register</li>
              <li>Notify the supervisory authority if required</li>
              <li>Notify affected data subjects if high risk</li>
              <li>Implement corrective measures</li>
            </ol>
          </SubSection>
        </Section>

        <Section title="10. Conclusion">
          <p>This DPIA concludes that the processing operations carried out by RE-KEY, with the technical and organisational measures described herein, present a <strong>low to medium residual risk</strong> to the rights and freedoms of data subjects.</p>
          <p>The main risks identified relate to:</p>
          <ol className="list-decimal pl-5 space-y-1">
            <li>Geolocation data processing (mitigated by consent-gating and fuzzing)</li>
            <li>AI content moderation (mitigated by human appeal and fail-open design)</li>
            <li>Cross-border data transfers (mitigated by SCCs and DPAs)</li>
          </ol>
          <p><strong>Recommendation:</strong> This DPIA should be reviewed and updated whenever there is a significant change in processing activities, technology, or applicable legislation.</p>
        </Section>

        <Section title="11. Approval">
          <Table
            headers={["Role", "Name", "Date", "Signature"]}
            rows={[
              ["Data Controller", "[TO COMPLETE]", "", ""],
              ["DPO (if appointed)", "[TO COMPLETE]", "", ""],
              ["Technical Lead", "[TO COMPLETE]", "", ""],
            ]}
          />
        </Section>

        <p className="text-xs text-muted-foreground pt-4 border-t border-border">
          See also the <Link to="/privacy" className="underline hover:text-foreground">Privacy Policy</Link> and <Link to="/terms" className="underline hover:text-foreground">Terms of Service</Link>.
        </p>
      </main>
    </div>
  );
}
