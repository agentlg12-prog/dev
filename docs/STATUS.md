# RE-KEY — Stato del progetto

**Ultimo aggiornamento:** 2026-06-09 — *aggiornare a ogni cambio rilevante*

> Snapshot operativo per agenti e umani. Il dettaglio dei lavori è in [TODO.md](./TODO.md); i bug e i fix in [audits/BUG_AUDIT.md](./audits/BUG_AUDIT.md).

## In una riga
App **live e funzionante** su https://rekey.city, dietro **beta gate** (password). Pagamenti in **test mode**. Hosting 100% Cloudflare + Supabase, ma il backend dipende ancora da `LOVABLE_API_KEY` per email/Stripe/AI → vedi [exit plan](./audits/LOVABLE_EXIT_PLAN.md).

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

## In corso / prossimi (dettaglio in TODO)
- 🔴 **Stripe LIVE** — oggi è in test mode; servono chiavi/prezzi/webhook live (TODO §2).
- 🟠 **Email transazionali** — infrastruttura pronta ma dormiente.
- 🟠 **Push notifications** — codice pronto, manca solo il progetto Firebase.
- 🟠 **Uscita da Lovable** — eliminare `LOVABLE_API_KEY` (email/Stripe/AI) → [LOVABLE_EXIT_PLAN.md](./audits/LOVABLE_EXIT_PLAN.md).
- 🟡 **Dati legali** — compilare i placeholder `[DA COMPLETARE]` (ragione sociale, indirizzo, email privacy) in Terms/Checkout/Privacy prima del go-live.

## Blocker noti (dipendenze esterne)
| Serve… | …per sbloccare |
|---|---|
| Resend API key (`emails:send`) | email transazionali + reminder Premium |
| Progetto Firebase (2 credenziali) | push notifications su device reali |
| Apple Developer (99 $/anno) | login Apple, build iOS firmata, deep-link nativi |
| Stripe LIVE (keys + prezzi + webhook) | incassi reali |

## Storia recente
- **2026-06-09 — deploy edge functions in produzione**: `payments-webhook` (refund/chargeback), `moderate-item`, `geocode-search`, `get-stripe-price` (rate limiting) deployate via `npx supabase functions deploy` — la CLI locale è già linkata e autenticata, il "blocker service-role key" non sussisteva. Smoke test ok (la CI continua a NON deployare le edge function: restano deploy manuali).
- **2026-06-09 — fix pagina bianca** (commit `c65cfe5`): ripristinati gli import mancanti `Index` + `ModerationDSA` in `App.tsx` (un commit "clean unused imports" aveva rimosso `Index`, usato solo nel JSX → `ReferenceError` → schermata bianca).
- **Batch compliance "code-only"** (15/15 item, vedi TODO): DPIA (P0-8), retention (P1-13), FK cascade, error tracking, refund handler, pagina DSA moderazione, KPI compliance (P2-22), BUG-27 (stringhe i18n), closed-loop Key nei T&C (P2-20).

## Discrepanze note / da verificare
- La pagina DSA moderazione esiste su route `/moderation-info` ma **non è linkata dal footer** (il footer linka solo `/dpia`): oggi è raggiungibile solo digitando l'URL. Il TODO la dà come "link nel footer" → allineare.
