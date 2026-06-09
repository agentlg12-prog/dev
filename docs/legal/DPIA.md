# Data Protection Impact Assessment (DPIA)

## RE-KEY — Zero Waste Marketplace

**Document version:** 1.0
**Date:** 2026-06-09
**Data Controller:** [TO COMPLETE: legal entity name and address]

---

## 1. Introduction

This Data Protection Impact Assessment (DPIA) is carried out pursuant to Article 35 of the General Data Protection Regulation (EU) 2016/679 (GDPR) for the processing operations performed by the RE-KEY platform.

RE-KEY is a zero-waste community marketplace that enables users to give away and collect unused items. The service is built as a web and mobile application with the following architecture:

- **Frontend:** React/TypeScript SPA, hosted on Cloudflare Pages
- **Backend:** Supabase (PostgreSQL, Auth, Edge Functions, Storage, pg_cron)
- **Payments:** Stripe (embedded checkout, subscriptions)
- **AI Moderation:** Google Gemini API
- **Geocoding:** OpenStreetMap / Photon (proxied server-side)
- **Push Notifications:** Firebase Cloud Messaging (FCM) / Apple Push Notification Service (APNs)
- **Email:** Resend (transactional authentication emails)

---

## 2. Necessity and Proportionality Assessment

### 2.1 Lawfulness of Processing (Art. 6 GDPR)

| Purpose | Legal Basis | Categories of Data |
|---|---|---|
| Account creation and management | Contract performance (Art. 6.1.b) | Email, display name, avatar, country, language |
| Item publishing and claiming | Contract performance (Art. 6.1.b) | Item descriptions, images, location data, chat messages |
| Key purchases and Premium subscription | Contract performance (Art. 6.1.b) | Transaction IDs, amounts, subscription status (via Stripe) |
| Content moderation (AI) | Legitimate interest (Art. 6.1.f) | Item titles, descriptions, images, chat messages |
| Geolocation for nearby items | Consent (Art. 6.1.a) | Device GPS coordinates |
| Push notifications | Consent (Art. 6.1.a) | Device tokens, notification preferences |
| Leaderboard and reputation | Contract performance (Art. 6.1.b) | Points, completed exchanges, urban area |
| Fraud prevention and abuse detection | Legitimate interest (Art. 6.1.f) | User activity patterns, device information |
| Tax and legal compliance | Legal obligation (Art. 6.1.c) | Transaction records, invoices |

### 2.2 Data Minimisation

The platform applies data minimisation principles:

- **Location data:** Exact GPS coordinates are never exposed publicly. Item locations are fuzzed with a stable random offset of 300–500 m. Exact coordinates are stored in a separate `item_locations` table accessible only via service-role and revealed only to the item owner and active claimer for pickup coordination.
- **Address data:** The public `items.address` field contains only a zone/neighbourhood label (e.g., "Milano, zona Navigli"). Full street addresses are stored in `item_locations.full_address` (service-role only) and revealed only when the owner explicitly shares them with a claimer.
- **Payment data:** Full card details are never stored by RE-KEY. Stripe handles all payment data; RE-KEY stores only transaction references, amounts, and customer IDs.
- **Chat messages:** Stored only for the duration of the exchange and deleted when the account is deleted.
- **Moderation data:** AI moderation decisions are logged with the decision, category, and latency but not the full content after processing.

---

## 3. Risk Assessment

### 3.1 High-Risk Processing Activities

| Risk | Description | Likelihood | Severity | Mitigation |
|---|---|---|---|---|
| **Geolocation tracking** | Collection of precise device GPS coordinates could reveal user movements and home address | Medium | High | Consent-gated (ePrivacy Art. 5(3)); exact coords never public; fuzzed 300–500 m for public display; coords stored service-role only |
| **AI content moderation** | Automated processing of user-generated content (text + images) with potential for false positives/negatives | Medium | Medium | Human appeal process available; fail-open on infra error; all decisions logged with reason and category; user can request human review |
| **Profiling (leaderboard)** | Monthly leaderboard creates a reputation profile based on user activity | Low | Medium | Points are activity-based only; no sensitive inferences; users can delete account and all associated data |
| **Children's data** | Platform could be used by minors below digital consent age | Medium | High | Age declaration at signup; service not directed at children; no specific child-directed features; data deletion available |
| **Cross-border data transfers** | Data processed by US-based providers (Stripe, Google, Supabase) | High | Medium | Standard Contractual Clauses (SCCs) and/or Data Privacy Framework (DPF) apply; DPA signed with all processors |
| **Data breach (database)** | Unauthorized access to user database containing PII | Low | High | Row-Level Security (RLS) on all tables; service-role access restricted; no direct client access to sensitive columns; encrypted at rest (Supabase) |
| **Push notification hijack** | Malicious actor could send phishing notifications to users | Low | Medium | Notification content is system-generated only; no user-controlled links in notifications; device tokens stored securely |
| **Payment fraud** | Unauthorized purchases or subscription abuse | Low | Medium | Stripe handles all payment fraud detection; idempotency keys prevent double-charging; webhook signature verification |

### 3.2 Residual Risks

After mitigation measures are applied, the residual risk level is assessed as **LOW to MEDIUM** for all processing activities. The highest residual risk relates to cross-border data transfers, which is mitigated by contractual safeguards (SCCs/DPF) but cannot be eliminated entirely.

---

## 4. Data Flows

### 4.1 Data Subjects

- **Registered users** (publishers, claimers, premium subscribers)
- **Anonymous visitors** (browse-only, no account)

### 4.2 Categories of Personal Data

| Category | Data Elements | Storage Location | Retention |
|---|---|---|---|
| Identity | Email, display name, avatar URL | `user_profiles` (Supabase) | Until account deletion |
| Authentication | Auth tokens, OAuth identifiers | `auth.users` (Supabase Auth) | Until account deletion |
| Location | Fuzzed coordinates (public), exact coordinates (private) | `items` (fuzzed), `item_locations` (exact, service-role) | Until item/account deletion |
| Financial | Transaction references, amounts, subscription status | `subscriptions`, `user_tokens`, `token_burns` | 10 years (tax obligations) |
| Content | Item titles, descriptions, images, chat messages | `items`, `messages`, `item_images` storage | Until account deletion |
| Moderation | Decision logs, categories, reasons | `moderation_decisions` | 1 year |
| Consent | Consent choices, timestamps | `localStorage` (client-side) | Until withdrawn or account deletion |
| Device | Push notification tokens, platform | `device_tokens` | Until logout or account deletion |
| Notifications | Notification content, read status | `notifications` | 90 days |

### 4.3 Data Processors (Sub-processors)

| Processor | Purpose | Location | Safeguards |
|---|---|---|---|
| Supabase Inc. | Database, Auth, Storage, Edge Functions | US (EU data region available) | SCCs, DPA |
| Stripe Inc. | Payment processing, subscriptions | US | SCCs, PCI-DSS, DPA |
| Google LLC (Gemini) | AI content moderation | US | SCCs, DPA |
| Google LLC (FCM) | Android push notifications | US | SCCs, DPA |
| Apple Inc. (APNs) | iOS push notifications | US | SCCs, DPA |
| OpenStreetMap Foundation | Geocoding (server-proxied) | EU | No PII transmitted |
| Cloudflare Inc. | CDN, Pages hosting, DNS | US | SCCs, DPA |
| Resend Inc. | Transactional email delivery | US | SCCs, DPA |

---

## 5. Technical and Organisational Measures

### 5.1 Security Measures

- **Encryption in transit:** All communications via HTTPS/TLS 1.3
- **Encryption at rest:** Supabase PostgreSQL encryption at rest
- **Access control:** Row-Level Security (RLS) on all database tables; service-role access restricted to edge functions
- **Authentication:** Passwordless (magic link) + Google OAuth; no password storage
- **API security:** JWT-based authentication on all edge functions; webhook signature verification (Stripe HMAC)
- **Input validation:** Server-side validation on all edge functions; price IDs validated against allowlist; content filtered for spam/inappropriate content
- **Rate limiting:** Implemented on email sending (Supabase Auth rate limits); AI moderation quota management
- **Audit logging:** All moderation decisions logged; payment events idempotent; cron job run details recorded

### 5.2 Privacy by Design

- **Consent management:** Granular consent system (geolocation, notifications, preferences) with localStorage persistence and real-time event-based updates
- **Data minimisation:** Only necessary data collected; exact location never public; payment data delegated to Stripe
- **Purpose limitation:** Each processing activity mapped to a specific legal basis
- **Storage limitation:** Automated cleanup via pg_cron jobs; account deletion purges all user data
- **Transparency:** Privacy Policy and Terms of Service available in-app; consent banner with granular controls

### 5.3 Data Subject Rights Implementation

| Right | Implementation |
|---|---|
| **Access (Art. 15)** | User data export via `export-user-data` edge function (JSON download) |
| **Rectification (Art. 16)** | Profile editing in-app; display name, country, avatar |
| **Erasure (Art. 17)** | Account deletion in-app via `delete-user_data` RPC; cascading deletion of all user data |
| **Restriction (Art. 18)** | Account suspension (ban) mechanism |
| **Portability (Art. 20)** | Data export in JSON format |
| **Objection (Art. 21)** | Consent withdrawal via consent banner; opt-out of notifications |
| **Automated decision-making (Art. 22)** | AI moderation with human appeal process; statement of reasons provided |

---

## 6. AI Moderation Specific Assessment

### 6.1 Nature of Processing

RE-KEY uses Google Gemini (AI model) to automatically moderate user-generated content (item titles, descriptions, images, and chat messages) to detect illegal or inappropriate content.

### 6.2 Categories of Content Flagged

- Weapons, firearms, ammunition
- Drugs, narcotics, drug paraphernalia
- Stolen goods, counterfeit products
- Hazardous materials
- Protected wildlife products
- Adult content, pornography, nudity
- Graphic violence, gore
- Hate symbols, racist content
- Personal data exposure (ID cards, license plates, minors' faces)

### 6.3 Safeguards

- **Human oversight:** Users can appeal moderation decisions through the Appeals system, which guarantees human review
- **Transparency:** Users are informed that AI moderation is used (Privacy Policy, Terms of Service)
- **Proportionality:** Only item titles, descriptions, and images are processed; no behavioural profiling
- **Fail-open:** System fails open on infrastructure errors to avoid blocking legitimate content
- **Logging:** All moderation decisions logged with category, reason, latency, and model version
- **Right to explanation:** Users receive a reason for each moderation decision

### 6.4 Risks Specific to AI Moderation

| Risk | Mitigation |
|---|---|
| False positives (legitimate content blocked) | Appeal process with human review; fail-open on errors |
| False negatives (inappropriate content passes) | Community reporting; periodic model evaluation |
| Bias in moderation | Regular review of moderation decisions; model updates |
| Over-blocking | Narrow rejection categories; reasonable interpretation (e.g., kitchen knife in context) |

---

## 7. Geolocation Specific Assessment

### 7.1 Nature of Processing

RE-KEY collects device GPS coordinates to show nearby items and determine the user's urban area for leaderboard purposes.

### 7.2 Safeguards

- **Consent required:** Geolocation is only accessed after explicit user consent (ePrivacy Art. 5(3))
- **Fuzzing:** Exact coordinates are never exposed publicly. A stable random offset of 300–500 m is applied before storing in the public `items` table
- **Server-side processing:** Geocoding is performed server-side; no direct browser-to-Nominatim calls
- **Minimal collection:** Only collected when user actively requests location-based features
- **Withdrawable:** Consent can be withdrawn at any time via the consent management interface

---

## 8. Cross-Border Data Transfers

### 8.1 Transfer Mechanisms

All transfers of personal data to processors outside the European Economic Area (EEA) are covered by:

- **Standard Contractual Clauses (SCCs):** EU Commission-approved contractual clauses for each processor
- **Data Privacy Framework (DPF):** Where applicable (e.g., US-based processors certified under DPF)
- **Data Processing Agreements (DPAs):** Signed with all sub-processors

### 8.2 Transfer Impact Assessment

A Transfer Impact Assessment (TIA) has been conducted for each US-based processor. The assessment concludes that:

- US law (FISA Section 702, EO 12333) could theoretically allow government access to data
- Technical measures (encryption, access controls) limit the risk of unauthorized access
- Contractual measures (SCCs, DPAs) provide enforceable rights for data subjects
- The residual risk is acceptable given the nature of the data processed

---

## 9. Data Breach Response

### 9.1 Detection

- Supabase audit logs for database access
- Edge function error logging
- Cron job failure monitoring

### 9.2 Notification

- **Supervisory authority:** Within 72 hours of becoming aware of a breach (Art. 33 GDPR)
- **Data subjects:** Without undue delay if high risk to rights and freedoms (Art. 34 GDPR)

### 9.3 Response Procedure

1. Identify and contain the breach
2. Assess the scope and severity
3. Notify the Data Controller
4. Document the breach in the breach register
5. Notify the supervisory authority if required
6. Notify affected data subjects if high risk
7. Implement corrective measures

---

## 10. Conclusion

This DPIA concludes that the processing operations carried out by RE-KEY, with the technical and organisational measures described herein, present a **low to medium residual risk** to the rights and freedoms of data subjects.

The main risks identified relate to:
1. Geolocation data processing (mitigated by consent-gating and fuzzing)
2. AI content moderation (mitigated by human appeal and fail-open design)
3. Cross-border data transfers (mitigated by SCCs and DPAs)

**Recommendation:** This DPIA should be reviewed and updated whenever there is a significant change in processing activities, technology, or applicable legislation.

---

## 11. Approval

| Role | Name | Date | Signature |
|---|---|---|---|
| Data Controller | [TO COMPLETE] | | |
| DPO (if appointed) | [TO COMPLETE] | | |
| Technical Lead | [TO COMPLETE] | | |
