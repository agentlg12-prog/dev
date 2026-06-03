# Report tecnico — Migrazione Lovable → Cloudflare

**Progetto:** RE-KEY (treasure-exchange)
**Branch/commit analizzato:** `main` @ `899a9e3`
**Data:** 2026-06-03

---

## 1. Executive Summary

La migrazione dell'**hosting frontend** su Cloudflare Pages è completata e funzionante,
ma il progetto **non è uscito da Lovable**: il backend (Supabase) dipende ancora in
modo critico da Lovable tramite la chiave `LOVABLE_API_KEY` e tre/quattro gateway
Lovable (OAuth, pagamenti Stripe, invio email, AI moderation).

| Dimensione | Stato |
|---|---|
| Migrazione hosting frontend (Lovable → CF Pages) | ✅ ~90% |
| Uscita reale da Lovable (de-vendoring) | ❌ ~30% |
| Pronto per la produzione | ❌ NO |

**Rischio #1:** un singolo segreto, `LOVABLE_API_KEY`, alimenta contemporaneamente
l'invio di **tutte le email** (verifica registrazione e reset password incluse),
**tutti i pagamenti Stripe** e la **moderazione AI**. Se quell'account/chiave Lovable
viene disattivato, gli utenti non possono più registrarsi, recuperare la password o pagare.

Due strategie possibili:
- **A — Cloudflare solo hosting:** si tiene Lovable Cloud come backend. Lavoro minimo,
  ma si resta agganciati a Lovable (single point of failure su `LOVABLE_API_KEY`).
- **B — Uscita completa da Lovable** (consigliata): si sostituiscono i 5 servizi. ~3–5 giorni.

---

## 2. Architettura attuale

**Frontend:** Vite 6 + React 18 + TypeScript + shadcn/ui (Radix) + Tailwind 3 +
React Router 6 (`BrowserRouter`) + TanStack Query. PWA (vite-plugin-pwa/workbox).
Multilingua it/en/de/es/fr.

**Hosting:** Cloudflare Pages — build `npm run build` → output `dist`.

**Backend:** Supabase — Postgres + Auth + Storage + Edge Functions (Deno) + pg_cron + pgmq.

**Mobile:** Capacitor 8 (android/ios), build via `codemagic.yaml` (iOS) e
GitHub Actions `build-apk.yml` (Android). Push via FCM.

### Integrazioni esterne

| Servizio | Dove | Provider effettivo |
|---|---|---|
| Database / Auth / Storage | `src/integrations/supabase/`, `supabase/` | Supabase (`iwgmannkhgmccnsmttqo`) |
| OAuth Google/Apple | `src/integrations/lovable/index.ts`, `Login.tsx` | Lovable (`oauth.lovable.app`) |
| Pagamenti Stripe | `supabase/functions/_shared/stripe.ts` | Lovable gateway (`connector-gateway.lovable.dev`) |
| Email (auth + transazionali) | `auth-email-hook`, `process-email-queue` | Lovable (`api.lovable.dev`) |
| Moderazione AI | `moderate-item`, `log-message-moderation` | Lovable AI (`ai.gateway.lovable.dev`) |
| Mappe / geocoding | `geocode-search`, Leaflet | OpenStreetMap/Nominatim |
| Push notifications | `send-push-notification` | Firebase Cloud Messaging |
| Cron jobs | migrations (pg_cron + pg_net) | Supabase |

**Edge functions (11):** auth-email-hook, process-email-queue, create-checkout,
create-portal-session, get-stripe-price, payments-webhook, moderate-item,
log-message-moderation, send-push-notification, delete-account, geocode-search.

---

## 3. Dipendenze Lovable residue

### 🔴 D1 — OAuth login (Google/Apple) — rischio ALTO
- **Dove:** `src/integrations/lovable/index.ts` → `createLovableAuth()` → `oauth.lovable.app`; usato in `Login.tsx`.
- **Azione:** configurare i provider OAuth direttamente in Supabase Auth e usare
  `supabase.auth.signInWithOAuth({ provider })`. Rimuovere `@lovable.dev/cloud-auth-js`.

### 🔴 D2 — Pagamenti Stripe (gateway Lovable) — rischio ALTO
- **Dove:** `supabase/functions/_shared/stripe.ts` — ogni chiamata Stripe viene riscritta su
  `connector-gateway.lovable.dev/stripe` con header `Lovable-API-Key`. Usato da
  create-checkout, create-portal-session, get-stripe-price.
- **Azione:** account Stripe proprio, `sk_live` come secret Supabase, rimuovere il rewrite del
  gateway (usare `new Stripe(key)` standard), riconfigurare i webhook verso `payments-webhook`.

### 🔴 D3 — Invio email (auth + transazionali) — rischio ALTO (bloccante)
- **Dove:** `process-email-queue` (`sendLovableEmail` → `api.lovable.dev`),
  `auth-email-hook` (`@lovable.dev/email-js` + `@lovable.dev/webhooks-js`, firma verificata con `LOVABLE_API_KEY`).
- **Impatto:** tutte le email passano da Lovable (verifica registrazione, reset password,
  magic link, cambio email, reauth, transazionali).
- **Azione:** migrare a Resend (o Postmark/SES). Sostituire `sendLovableEmail` con SDK Resend,
  riconfigurare il Send Email Hook di Supabase Auth, configurare DNS SPF/DKIM/DMARC su `re-token.app`.
  I template in `_shared/email-templates/` sono riusabili.

### 🟠 D4 — Moderazione AI — rischio MEDIO
- **Dove:** `moderate-item` / `log-message-moderation` → `ai.gateway.lovable.dev`.
- **Azione:** provider AI diretto (OpenAI/Anthropic/Workers AI) con endpoint OpenAI-compatibile.

### 🟡 D5 — Cosmetici / dev — rischio BASSO
- `lovable-tagger` in `vite.config.ts` (solo dev, non in produzione).
- `index.html` meta `twitter:site` (corretto in questo intervento → `@RE-KEY`).
- `geocode-search` User-Agent `(lovable.app)`.
- `auth-email-hook` `SAMPLE_PROJECT_URL` (solo preview).
- `PaymentTestModeBanner.tsx` link a `docs.lovable.dev`.

### ⚠️ Anomalia di configurazione
`supabase/config.toml` ha `project_id = "kwqdyfdqxccuwgxxgoyr"`, ma il frontend punta a
`iwgmannkhgmccnsmttqo`. Verificare a quale progetto sono deployate le edge functions e
allineare il `config.toml`.

---

## 4. Audit Cloudflare

| Servizio CF | Stato | Note |
|---|---|---|
| Pages | ✅ Compatibile | SPA Vite. Aggiunto `public/_redirects` (`/* /index.html 200`) per i deep-link. |
| Workers | ➖ Non in uso | Backend = Supabase Edge Functions (Deno), non Workers. |
| D1 | ➖ Non applicabile | DB = Postgres con RLS/pg_cron/pgmq. D1 (SQLite) = riscrittura pesante. |
| R2 | ➖ Non in uso | Storage su Supabase (`item-images`, `avatars`). |
| KV | ➖ Non in uso | — |
| Queues | ➖ Non in uso | Code email = pgmq (Postgres). |
| Durable Objects | ➖ Non in uso | — |

L'unico servizio Cloudflare pertinente è **Pages**. Gli altri non sono incompatibili,
semplicemente non pertinenti perché lo stato vive su Supabase.

---

## 5. Servizi gestiti da Lovable — stato oggi

| Servizio | Come funziona oggi | Funzionerà dopo? | Modifiche |
|---|---|---|---|
| Email registrazione/verifica | Supabase Auth → auth-email-hook → coda → sendLovableEmail | ⚠️ Solo con `LOVABLE_API_KEY` | Resend (D3) |
| Reset password / magic link | Stesso flusso Lovable | ⚠️ Idem | D3 |
| Email transazionali | Coda transactional_emails → Lovable | ⚠️ Idem | D3 |
| DB connessione | supabase-js + anon key + RLS | ✅ Sì | Nessuna |
| Migrazioni | supabase/migrations (46 file) | ✅ Sì | Allineare config.toml |
| RLS | ~22 policy | ✅ Sì | Audit policy |
| Backup | Piano Supabase | ⚠️ Dipende dal piano | Verificare PITR |
| Stripe checkout | create-checkout (embedded) via gateway Lovable | ⚠️ Solo via Lovable | Stripe diretto (D2) |
| Stripe webhook | payments-webhook, HMAC autonomo | ✅ Sì | Riconfigurare endpoint |
| Abbonamenti | tabella subscriptions, upsert da webhook | ✅ Sì | D2 |
| Auth login/signup | Email/pwd = Supabase; OAuth = Lovable | ⚠️ OAuth da Lovable | D1 |
| Sessioni / refresh | Supabase (persistSession, autoRefreshToken) | ✅ Sì | Nessuna |

---

## 6. Sicurezza

| # | Problema | Gravità | Dettaglio | Stato |
|---|---|---|---|---|
| S1 | `.env`/`.env.development` tracciati in git | 🟠 Media | Contengono anon key, pk_test, beta password | ✅ Rimossi dal tracking + `.gitignore` aggiornato |
| S2 | Beta password in chiaro + bundlata nel client | 🟡 Bassa-Media | `VITE_BETA_PASSWORD` finisce nel bundle JS | ⚠️ Da ruotare (è anche nella storia git) |
| S3 | Pagamenti in TEST MODE | 🟠 Media | `.env.development` usa `pk_test_` | ⚠️ Passare a live prima del go-live |
| S4 | Edge functions `verify_jwt=false` | 🟢 Info | Validano comunque l'utente internamente | ✅ OK |
| — | Nessun secret server hardcoded | — | service_role / sk_live / LOVABLE_API_KEY solo come secret Supabase | ✅ |
| — | Token pack server-authoritative | — | create-checkout ignora il tokenAmount del client | ✅ |
| — | RLS da auditare | 🟡 | Audit bucket pubblici, admin, subscriptions | ⚠️ |

**Da fare ancora su sicurezza:**
- Ruotare la beta password (resta nella storia git: i valori vecchi vanno considerati compromessi).
- `npm audit` sulle dipendenze.

---

## 7. Stato migrazione e piano d'azione

**Hosting ~90% ✅ · de-Lovable ~30% ❌**

| Pri | Problema | Soluzione | Complessità | Stato |
|---|---|---|---|---|
| P0 | Email via Lovable (D3) | Resend | Media (1–1.5 gg) | ⏳ Richiede account Resend + DNS |
| P0 | Stripe via gateway Lovable (D2) | Stripe nativo | Media (1 gg) | ⏳ Richiede account Stripe |
| P0 | `.env` in git + beta pwd (S1/S2) | Untrack + ruotare | Bassa | ✅ Untrack fatto / ⏳ rotazione pwd |
| P1 | OAuth via Lovable (D1) | OAuth Supabase | Bassa-Media | ⏳ Richiede config provider |
| P1 | Routing SPA su CF Pages | `_redirects` | Bassa | ✅ Fatto |
| P1 | Stripe in test mode (S3) | Live keys | Bassa | ⏳ |
| P2 | Moderazione AI Lovable (D4) | Provider AI diretto | Bassa | ⏳ |
| P2 | config.toml progetto errato | Allineare project_id | Bassa | ⏳ Verifica |
| P3 | Cosmetici Lovable (D5) | Pulizia | Bassa | 🔶 Parziale (meta twitter fatto) |

---

## 8. Checklist produzione

**✅ Già pronto:** build CF Pages, DB/RLS, webhook Stripe HMAC, token server-authoritative,
cron Supabase-native, push FCM, storage con policy, i18n, PWA, nessun secret server nel repo.

**⚠️ Da verificare:** deep-link SPA (ora con `_redirects`), backup/PITR Supabase, audit RLS,
DNS email, anomalia config.toml, `npm audit`.

**❌ Bloccante:** email dipendenti da `LOVABLE_API_KEY`, pagamenti in test mode + gateway Lovable,
rotazione beta password.

---

## 9. Alternative a Lovable

| Funzione | Soluzione consigliata | Costo | Complessità |
|---|---|---|---|
| Email | Resend (3k/mese free, poi ~$20/mese) | Free → $20/mo | Media |
| Database | Tieni Supabase Postgres | Free → $25/mo | — |
| Auth | Supabase Auth nativo (OAuth diretto) | Incluso | Bassa |
| Stripe | Stripe nativo (account proprio) | Fee Stripe | Media |
| Storage | Tieni Supabase Storage (o R2) | Incluso / R2 | Bassa / Media |
| Cron Jobs | Tieni pg_cron Supabase | Incluso | — |
| Analytics | Cloudflare Web Analytics o Plausible | Free | Bassa |
| AI moderation | Workers AI o OpenAI/Anthropic diretto | pay-per-use | Bassa |

**Stack target consigliato:** Cloudflare Pages (frontend) + Supabase (DB/Auth/Storage/Functions/cron)
+ Resend (email) + Stripe nativo. Mantiene ~90% del codice ed elimina la dipendenza da `LOVABLE_API_KEY`.
