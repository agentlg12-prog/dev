# Piano d'azione — Uscita completa da Lovable

**Progetto:** RE-KEY (treasure-exchange)
**Obiettivo:** rendere l'app 100% indipendente da Lovable, mantenendo lo stack
**Cloudflare Pages (frontend) + Supabase (backend) + Resend (email) + Stripe nativo**.
**Data piano:** 2026-06-03

> Vedi l'audit completo in [`MIGRATION_AUDIT.md`](./MIGRATION_AUDIT.md).

---

## Principio guida

Esiste **un solo segreto Lovable** da eliminare: `LOVABLE_API_KEY`. Oggi alimenta
contemporaneamente: invio email, gateway pagamenti Stripe, moderazione AI. In più c'è
il pacchetto frontend `@lovable.dev/cloud-auth-js` per l'OAuth. Quando, alla fine del
piano, `grep -ri lovable` non restituisce più riferimenti runtime e nessun secret
`LOVABLE_*` è più usato, la migrazione è completa.

**Stato attuale:** hosting frontend su Cloudflare Pages ✅ — backend ancora agganciato a Lovable ❌.

---

## Ordine di esecuzione consigliato

| # | Workstream | Perché in questo ordine | Effort | Bloccante go-live |
|---|---|---|---|---|
| WS0 | Hardening env + build | Veloce, sblocca la rimozione di `.env` | ~1h | No |
| WS1 | **Email → Resend** | Senza email niente verifica registrazione / reset password | 1–1.5 gg | **SÌ** |
| WS2 | **Stripe nativo** | Senza pagamenti il modello di business non gira | ~1 gg | **SÌ** |
| WS3 | OAuth nativo Supabase | Login Google/Apple oggi passa da Lovable | 0.5 gg | Medio |
| WS4 | Moderazione AI diretta | Degrada ma non blocca il core | 0.5 gg | No |
| WS5 | Pulizia + verifica finale | Rimuove pacchetti e residui | 0.5 gg | No |

Totale stimato: **~4–5 giornate** di lavoro.

---

## WS0 — Hardening environment & build (~1h)

**Obiettivo:** togliere le variabili dal repo senza rompere il deploy Cloudflare.

1. In **Cloudflare Pages → Settings → Environment variables**, impostare per
   *Production* **e** *Preview*:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `VITE_SUPABASE_PROJECT_ID`
   - `VITE_PAYMENTS_CLIENT_TOKEN` → `pk_live_…` in Production, `pk_test_…` in Preview
   - `VITE_BETA_PASSWORD` → **nuovo valore** (la vecchia `rekey2026####` è nella storia git → compromessa)
2. Trigger di un deploy di prova e verifica che l'app si connetta a Supabase.
3. Solo allora: `git rm --cached .env .env.development && git commit`.
   (`.gitignore` e `.env.example` sono già pronti dal commit di hardening.)
4. Ruotare la beta password ovunque sia documentata.

**Rollback:** ripristinare `.env` da git history se il deploy fallisce.

---

## WS1 — Email → Resend (1–1.5 gg) · BLOCCANTE

**File coinvolti:** `supabase/functions/process-email-queue/index.ts`,
`supabase/functions/auth-email-hook/index.ts`. I template
`supabase/functions/_shared/email-templates/*` si riusano invariati.

### Step
1. **Account + dominio Resend**
   - Creare account Resend, aggiungere il dominio `re-token.app` (e/o sottodominio
     mittente `notify.re-token.app`).
   - Pubblicare i record DNS richiesti: **SPF**, **DKIM**, **DMARC**. Attendere la verifica.
2. **Secret Supabase** (Dashboard → Edge Functions → Secrets):
   - aggiungere `RESEND_API_KEY`
   - aggiungere `SEND_EMAIL_HOOK_SECRET` (vedi step 4)
3. **`process-email-queue`** — sostituire l'invio:
   - rimuovere `import { sendLovableEmail } from 'npm:@lovable.dev/email-js'`
   - inviare via API Resend:
     ```ts
     const res = await fetch("https://api.resend.com/emails", {
       method: "POST",
       headers: {
         Authorization: `Bearer ${Deno.env.get("RESEND_API_KEY")}`,
         "Content-Type": "application/json",
         "Idempotency-Key": payload.idempotency_key ?? payload.message_id,
       },
       body: JSON.stringify({
         from: payload.from,            // "RE-KEY <noreply@re-token.app>"
         to: payload.to,
         subject: payload.subject,
         html: payload.html,
         text: payload.text,
       }),
     });
     if (!res.ok) throw Object.assign(new Error(await res.text()), { status: res.status });
     ```
   - la logica di coda/retry/DLQ/rate-limit resta identica (gestisce già 429/403 via `status`).
4. **`auth-email-hook`** — il webhook oggi è firmato da Lovable. Passare al
   **Send Email Hook nativo di Supabase** (Standard Webhooks):
   - rimuovere `@lovable.dev/email-js` e `@lovable.dev/webhooks-js`
   - verificare la firma con `standardwebhooks` usando `SEND_EMAIL_HOOK_SECRET`
   - mappare il payload nativo Supabase (`{ user, email_data: { token, token_hash, redirect_to, email_action_type } }`)
     ai props dei template React Email già esistenti
   - mantenere l'enqueue nella coda `auth_emails` (architettura invariata)
5. **Configurare Supabase Auth** → Authentication → Emails → **Send Email Hook**:
   URL = `https://<project>.supabase.co/functions/v1/auth-email-hook`, secret =
   `SEND_EMAIL_HOOK_SECRET`. **Disabilitare** l'hook Lovable.
6. **Test E2E:** signup (email di verifica), reset password, magic link, cambio email,
   email transazionale (es. conferma acquisto chiavi).

**Definition of done:** nessun riferimento a `@lovable.dev/email-js`, `api.lovable.dev`,
`LOVABLE_SEND_URL`; email recapitate da `re-token.app`.

---

## WS2 — Stripe nativo (~1 gg) · BLOCCANTE

**File coinvolti:** `supabase/functions/_shared/stripe.ts`,
`create-checkout`, `create-portal-session`, `get-stripe-price`, `payments-webhook`.

> Nota positiva: `verifyWebhook()` in `_shared/stripe.ts` implementa già lo schema di
> firma standard di Stripe (`t=…,v1=…`), quindi è **compatibile con i webhook Stripe nativi
> senza modifiche**. Va solo aggiornato il signing secret.

### Step
1. **Account Stripe** proprio. Ottenere `sk_test_…` e (a go-live) `sk_live_…`,
   `pk_test_…` / `pk_live_…`.
2. **`_shared/stripe.ts`** — rimuovere il gateway Lovable:
   - eliminare `GATEWAY_STRIPE_BASE` e l'header `Lovable-API-Key`
   - `createStripeClient`: `return new Stripe(getConnectionApiKey(env), { apiVersion: "2025-…" })`
   - `getConnectionApiKey` ora legge le **vere** chiavi Stripe
3. **Secret Supabase:** impostare `STRIPE_SANDBOX_API_KEY=sk_test_…`,
   `STRIPE_LIVE_API_KEY=sk_live_…`. Rimuovere `LOVABLE_API_KEY` dall'uso pagamenti.
4. **Prodotti/prezzi** nel proprio account Stripe: ricreare i token-pack con
   `lookup_keys` = `token_1`, `token_5`, `token_10`, `token_20` (+ il prezzo
   ricorrente per Premium). In `payments-webhook` si può rimuovere il fallback
   `price.metadata.lovable_external_id` e usare `price.id`.
5. **Webhook Stripe:** in Dashboard Stripe creare due endpoint →
   `https://<project>.supabase.co/functions/v1/payments-webhook?env=sandbox` e `?env=live`.
   Copiare i signing secret in `PAYMENTS_SANDBOX_WEBHOOK_SECRET` /
   `PAYMENTS_LIVE_WEBHOOK_SECRET`. Eventi: `checkout.session.completed`,
   `customer.subscription.created/updated/deleted`.
6. **Frontend:** `VITE_PAYMENTS_CLIENT_TOKEN` = `pk_live_`/`pk_test_` reale (già da WS0).
   L'embedded checkout (`@stripe/react-stripe-js`) funziona invariato.
7. **Test:** acquisto token-pack (accredito chiavi via `add_user_keys`), abbonamento
   Premium, gestione portale, cancellazione abbonamento.

**Definition of done:** nessun riferimento a `connector-gateway.lovable.dev`; checkout e
webhook funzionano con chiavi Stripe proprie.

---

## WS3 — OAuth nativo Supabase (~0.5 gg)

**File coinvolti:** `src/pages/Login.tsx`; eliminare
`src/integrations/lovable/index.ts`; rimuovere `@lovable.dev/cloud-auth-js` da `package.json`.

### Step
1. **Google:** in Google Cloud Console creare OAuth Client (Web), redirect
   `https://<project>.supabase.co/auth/v1/callback`. Inserire client id/secret in
   Supabase → Auth → Providers → Google.
2. **Apple:** creare Service ID + key, configurare Supabase → Auth → Providers → Apple.
3. **`Login.tsx`** — sostituire le due handler:
   ```ts
   const handleGoogleLogin = () =>
     supabase.auth.signInWithOAuth({
       provider: "google",
       options: { redirectTo: window.location.origin + redirectTo },
     });
   // idem provider: "apple"
   ```
   Rimuovere `import { lovable } from "@/integrations/lovable/index"`.
4. **Mobile (Capacitor):** l'OAuth nativo richiede gestione del deep-link di ritorno
   (custom URL scheme / `appUrlOpen`). Verificare il flusso su Android/iOS, non solo web.
5. **Test:** login Google e Apple su web e su build mobile.

**Definition of done:** `@lovable.dev/cloud-auth-js` rimosso, nessuna chiamata a `oauth.lovable.app`.

---

## WS4 — Moderazione AI diretta (~0.5 gg)

**File coinvolti:** `supabase/functions/moderate-item/index.ts`,
`supabase/functions/log-message-moderation/index.ts`.

### Step
1. Scegliere il provider: **OpenAI** (`gpt-4o-mini`, supporta function calling, economico),
   Anthropic, o Cloudflare Workers AI.
2. Sostituire endpoint e auth:
   ```ts
   await fetch("https://api.openai.com/v1/chat/completions", {
     method: "POST",
     headers: {
       Authorization: `Bearer ${Deno.env.get("OPENAI_API_KEY")}`,
       "Content-Type": "application/json",
     },
     body: JSON.stringify(body), // schema tools/function-calling invariato
   });
   ```
3. Secret Supabase: `OPENAI_API_KEY`. Rimuovere `LOVABLE_API_KEY` dalla moderazione.
4. **Test:** pubblicazione item lecito (passa) e item proibito (bloccato);
   moderazione messaggi.

**Definition of done:** nessuna chiamata a `ai.gateway.lovable.dev`.

---

## WS5 — Pulizia e verifica finale (~0.5 gg)

1. **Rimuovere dipendenze npm:** `@lovable.dev/cloud-auth-js`, `lovable-tagger`.
2. **`vite.config.ts`:** rimuovere `import { componentTagger } from "lovable-tagger"` e
   `mode === "development" && componentTagger()`.
3. **Allineare `supabase/config.toml`:** il `project_id` (`kwqdyfdqxccuwgxxgoyr`) NON
   coincide col progetto frontend (`iwgmannkhgmccnsmttqo`). Verificare a quale progetto
   sono deployate le functions e correggere.
4. **Cosmetici:** User-Agent in `geocode-search`, `SAMPLE_PROJECT_URL` in
   `auth-email-hook`, link `docs.lovable.dev` in `PaymentTestModeBanner.tsx`.
5. **Verifica indipendenza:**
   ```sh
   grep -ri "lovable" src/ supabase/functions/ index.html vite.config.ts
   # atteso: 0 riferimenti runtime (al più commenti storici)
   ```
6. **Eliminare il secret `LOVABLE_API_KEY`** da Supabase quando nessuna funzione lo usa più.

---

## Tabella migrazione secret

| Funzione | Secret Lovable (oggi) | Secret nuovo (target) | Dove |
|---|---|---|---|
| Email | `LOVABLE_API_KEY`, `LOVABLE_SEND_URL` | `RESEND_API_KEY`, `SEND_EMAIL_HOOK_SECRET` | Supabase Edge Secrets |
| Stripe | `LOVABLE_API_KEY` + connection keys | `STRIPE_TEST_API_KEY` (sk_test), `STRIPE_LIVE_API_KEY` (sk_live) | Supabase Edge Secrets |
| Stripe webhook | (gateway Lovable) | `PAYMENTS_SANDBOX_WEBHOOK_SECRET`, `PAYMENTS_LIVE_WEBHOOK_SECRET` | Supabase Edge Secrets |
| OAuth | `@lovable.dev/cloud-auth-js` | Google/Apple client id+secret | Supabase Auth Providers |
| AI moderation | `LOVABLE_API_KEY` | `OPENAI_API_KEY` | Supabase Edge Secrets |
| Frontend client | `VITE_*` in `.env` committato | stesse var su CF Pages dashboard | Cloudflare Pages |

---

## Definition of Done — "Lovable = 0"

- [ ] WS0 — `VITE_*` su dashboard CF, `.env` rimosso dal repo, beta password ruotata
- [ ] WS1 — email inviate da Resend; signup/recovery/magic-link/transazionali testati
- [ ] WS2 — checkout e webhook su account Stripe proprio; pagamenti live testati
- [ ] WS3 — login Google/Apple via Supabase su web e mobile
- [ ] WS4 — moderazione su provider AI diretto
- [ ] WS5 — pacchetti `@lovable.dev/*` e `lovable-tagger` rimossi; `config.toml` allineato
- [ ] `grep -ri lovable` → 0 riferimenti runtime
- [ ] Secret `LOVABLE_API_KEY` eliminato da Supabase
- [ ] Test di regressione completo + `npm audit` pulito

A questo punto il progetto è completamente indipendente da Lovable.
