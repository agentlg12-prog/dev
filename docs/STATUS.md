# RE-KEY — Stato del progetto

**Ultimo aggiornamento:** 2026-06-12 — *aggiornare a ogni cambio rilevante*

> Snapshot operativo per agenti e umani. Il dettaglio dei lavori è in [TODO.md](./TODO.md); i bug e i fix in [audits/BUG_AUDIT.md](./audits/BUG_AUDIT.md).

## In una riga
App **live e funzionante** su https://rekey.city, dietro **beta gate** (password). Pagamenti in **test mode**. Hosting 100% Cloudflare + Supabase; runtime **100% de-Lovable** (email via Resend, Stripe nativo, AI via Gemini — 0 riferimenti a `LOVABLE_API_KEY`).

## Ambienti
| Ambiente | URL | Note |
|---|---|---|
| Produzione | https://rekey.city | Cloudflare Workers · deploy automatico su push `main` · **beta gate attivo** |
| Dev locale | http://localhost:8080 | `npm run dev` |

## Cosa è live / fatto
- ✅ **Core marketplace** — pubblica / sfoglia / reclama oggetti, mappa, chat di ritiro.
- ✅ **Auth** — Google + magic link (Apple/Facebook presenti ma nascosti, da attivare).
- ✅ **Economia Key** — Stripe embedded checkout (test), Premium, leaderboard urbana, Punti.
- ✅ **Admin** — dashboard, moderazione, utenti, ricorsi + KPI di compliance.
- ✅ **Moderazione AI** server-side (`moderate-item`) + idempotenza webhook Stripe.
- ✅ **Privacy/legale in codice** — Privacy, Terms (+ checkbox al signup), consent banner + geo-gating, mascheramento posizione, export dati (GDPR 15/20), cancellazione account completa (art. 17), DPIA, pagina DSA moderazione, retention via pg_cron, FK `ON DELETE CASCADE`, rate limiting, error tracking + alerting cron.
- ✅ **Email transazionali** (2026-06-09) — notifica → email via Resend per: nuova richiesta di ritiro, promemoria ritiro (day1/day2), conferma acquisto Key. Trigger `trg_dispatch_email` → edge function `send-transactional-email`. Magic link e auth email già su Resend.

## In corso / prossimi (dettaglio in TODO)
- 🔴 **Stripe LIVE** — oggi è in test mode; servono chiavi/prezzi/webhook live (TODO §2).
- 🟠 **Push notifications Android** — ✅ FCM configurato (progetto `re-key-a9b42`, `google-services.json` committato, secret `FIREBASE_SERVICE_ACCOUNT_JSON` impostato, function live). Resta solo il test su device reale (dietro firma di release). **iOS** ancora bloccato da Apple Developer (APNs).
- 🟡 **Reminder pre-rinnovo Premium** — ora sbloccato (Resend key attiva), da implementare (TODO §12 P1-16).
- 🟡 **Dati legali** — compilare i placeholder `[DA COMPLETARE]` (ragione sociale, indirizzo, email privacy) in Terms/Checkout/Privacy prima del go-live.

## Blocker noti (dipendenze esterne)
| Serve… | …per sbloccare |
|---|---|
| ~~Progetto Firebase (2 credenziali)~~ ✅ fatto (`re-key-a9b42`, 2026-06-12) | ~~push Android~~ → ora serve solo la firma di release per il test su device |
| Apple Developer (99 $/anno) | login Apple, build iOS firmata, deep-link nativi, **push iOS (APNs)** |
| Stripe LIVE (keys + prezzi + webhook) | incassi reali |

## Storia recente
- **2026-06-12 — performance & build (TODO §6)**: hero `png`→`webp` (asset spedito 1529 KB→**113 KB**, −93%); chunk `index` 648 KB→**300 KB** via `manualChunks` per i vendor eager (supabase/radix/tanstack ora chunk separati, cacheabili e paralleli); `npm audit fix` → **0 vuln** (era 15, incl. critica vitest). Tutto solo locale finché non si pusha. *Resta aperto:* paginazione feed (`useItems`) — bloccata da un catch architetturale (filtri categoria/distanza client-side), serve decisione di prodotto.
- **2026-06-12 — deploy fix `⏳ da deployare`**: le migration BUG-33 (`20260613100000`), BUG-34 (`20260613110000`), cron/purge (`20260613000001`) e ledger refund (`20260613000002`) risultavano **già applicate** sul DB remoto (`db push` → "up to date"); ri-deployata l'edge function **`payments-webhook`** col fix glue di BUG-33 (la CI non deploya le edge function). Ora live: revoca Key su refund/chargeback, scadenza claim (BUG-34), alerting/purge cron. **Alerting cron**: `check_cron_failures()` riscritta per leggere la config da **Supabase Vault** (`20260613120000`) perché `ALTER DATABASE SET app.*` è vietato su Supabase — i due secret (`resend_api_key`/`admin_email`) sono stati salvati in Vault il 2026-06-12 → alerting cron operativo.
- **2026-06-09 — email transazionali live**: Resend API key (`emails:send`) fornita e impostata come secret `RESEND_API_KEY`. Nuova edge function `send-transactional-email` (proof-of-trigger come `send-push-notification`, dedup via `email_send_log` + `Idempotency-Key` Resend, suppression list) + trigger `trg_dispatch_email` su `notifications` (migration `20260613000000`) + notifica `keys_purchased` da `payments-webhook`. Il push della migration ha applicato anche `20260612000004_refund_handler` e `20260612000005_compliance_kpis` che risultavano **ancora pendenti sul DB remoto** (il TODO le dava già deployate — ora lo sono davvero). Verificato: invio diretto Resend `delivered`, probe edge function ok, OTP magic-link ok con la nuova chiave. ⚠️ Residuo: i setting DB `app.resend_api_key`/`app.admin_email` per l'alerting cron (`check_cron_failures`) non sono impostabili dai canali CLI — vanno settati una volta dal SQL editor.
- **2026-06-09 — deploy edge functions in produzione**: `payments-webhook` (refund/chargeback), `moderate-item`, `geocode-search`, `get-stripe-price` (rate limiting) deployate via `npx supabase functions deploy` — la CLI locale è già linkata e autenticata, il "blocker service-role key" non sussisteva. Smoke test ok (la CI continua a NON deployare le edge function: restano deploy manuali).
- **2026-06-09 — fix pagina bianca** (commit `c65cfe5`): ripristinati gli import mancanti `Index` + `ModerationDSA` in `App.tsx` (un commit "clean unused imports" aveva rimosso `Index`, usato solo nel JSX → `ReferenceError` → schermata bianca).
- **Batch compliance "code-only"** (15/15 item, vedi TODO): DPIA (P0-8), retention (P1-13), FK cascade, error tracking, refund handler, pagina DSA moderazione, KPI compliance (P2-22), BUG-27 (stringhe i18n), closed-loop Key nei T&C (P2-20).

## Discrepanze note / da verificare
- La pagina DSA moderazione esiste su route `/moderation-info` ma **non è linkata dal footer** (il footer linka solo `/dpia`): oggi è raggiungibile solo digitando l'URL. Il TODO la dà come "link nel footer" → allineare.
