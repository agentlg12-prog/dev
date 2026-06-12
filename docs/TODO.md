# RE-KEY — TODO / lavori futuri

**Ultimo aggiornamento:** 2026-06-12
**Scopo:** raccolta di tutto ciò che è stato individuato durante migrazione + audit ma **non ancora fatto** o **rimandato** (per scelta, perché richiede account esterni, o perché è una decisione di prodotto). I bug già risolti sono in [`BUG_AUDIT.md`](./audits/BUG_AUDIT.md).

Legenda priorità: 🔴 alta · 🟠 media · 🟡 bassa · 🔒 = bloccato da account/servizio esterno · 💸 = ha un costo

---

## 1. Auth & Login providers

- [ ] 🟠 🔒 **Login con Apple — nascosto, da attivare** — pulsante nascosto in `src/pages/Login.tsx` (~L181). Richiede l'**Apple Developer Program** (💸 99 $/anno, lo stesso necessario per pubblicare sull'App Store; la regola App Store 4.8 *obbliga* "Sign in with Apple" se offri altri social login). Step: iscrizione Apple Developer → configura Service ID + key → abilita il provider `apple` in Supabase Auth → ripristina il bottone che chiama `handleAppleLogin`.
- [ ] 🟡 🔒 **Login con Facebook — nascosto, da attivare** — pulsante nascosto in `src/pages/Login.tsx` (~L181). Step: crea una app su **Meta for Developers** → abilita il provider `facebook` in Supabase Auth (App ID + secret) → ripristina il bottone che chiama `handleFacebookLogin` (icona + chiave i18n `login.continue_facebook`).
- [x] ✅ Google login: attivo e funzionante (web).
- [x] ✅ Email: solo magic link (passwordless), nessuna password.

---

## 2. Pagamenti (Stripe)

- [ ] 🔴 💸 **Attivare la modalità LIVE (pagamenti reali)** — oggi gira in **sandbox/test** (chiavi `sk_test`/`pk_test`). Per incassare davvero servono: chiavi `sk_live`/`pk_live`, ri-creare i **prezzi (price) in live**, creare un **webhook endpoint live** con il signing secret, e impostare i secret live nelle env (Supabase functions + frontend). L'`environment` è già propagato end-to-end nel codice → manca solo la configurazione delle credenziali/prezzi live.
- [x] ✅ 🟠 **Gestione rimborsi / chargeback** (2026-06-12) — handler `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed` in `payments-webhook` con `revoke_keys_for_charge_event()` RPC. **Deployata in produzione il 2026-06-09** (`payments-webhook` v9). Il glue rotto è stato sanato con BUG-33 (sotto).
- [x] ✅ 🔴 **BUG-33 — Revoca Key su refund/chargeback inerte (silenziosa)** (trovato 2026-06-12, **fix 2026-06-12, ✅ deployato 2026-06-12**: migration già applicate + `payments-webhook` ri-deployata) — il ledger SQL era corretto ma il **glue nel webhook non passava mai un id valido**, quindi nessun refund/chargeback revocava davvero le Key. Due difetti indipendenti in `supabase/functions/payments-webhook/index.ts`:
  - **A — charge id mai catturato all'accredito** (ex L69): `session.payment_intent?.charges?.data?.[0]?.id`. Nell'evento `checkout.session.completed`, `session.payment_intent` è una **stringa** `pi_…` (nessun `expand`), quindi `.charges` è `undefined` → `chargeId` sempre `null` → ogni riga `key_credits` con `stripe_charge_id = NULL`.
  - **B — al refund si filtrava per l'id sbagliato** (ex L149): `charge.id` = `ch_…` per `charge.refunded` ma `dp_…` (id **disputa**) per `charge.dispute.*` → il `where stripe_charge_id = p_charge_id` non matchava mai.
  - **✅ Deployato 2026-06-12:** migration `db push` risultavano già applicate (remote up-to-date); `payments-webhook` ri-deployata (la CI non deploya le edge function). Glue ora live.
  - **Fix applicato:** allineati i due lati su `payment_intent` (stringa stabile presente sia in session sia in Charge/Dispute). 1) migration `20260613100000_refund_match_by_payment_intent.sql`: nuova colonna `key_credits.stripe_payment_intent` + indice; `credit_keys_for_stripe_event` ora accetta `p_payment_intent` e lo registra; `revoke_keys_for_charge_event` matcha per `stripe_payment_intent`. 2) webhook credit: estrae `paymentIntentId` dalla session (string-or-object). 3) webhook revoke: usa `obj.payment_intent` (Charge **e** Dispute lo espongono). 4) sim aggiornato: nuovo `sim/src/stripeWebhook.ts` (mirror dell'estrazione id + builder degli eventi Stripe reali) → `purchasePack`/`chargeback` ora **esercitano il glue**, non più solo le RPC. Verificato con `sim/src/refund-check.ts` (credit→saldo 5, dispute→revoke 5 + saldo clampato a 0, 2° dispute idempotente, `charge.refunded` revoca). Migration replay pulito (96 applied, 0 failed). ⚠️ **Deploy manuale:** `npx supabase db push` + `npx supabase functions deploy payments-webhook`.
- [ ] 🟡 **Riuso cliente Stripe stabile** — alla ri-sottoscrizione dopo scadenza si può creare un customer duplicato. Salvare/riusare uno `stripe_customer_id` stabile per utente (minore, follow-up di BUG-4 già fixato).
- [x] ✅ 🟡 **Sblocco Premium giornaliero non rimborsato all'annullamento** (trovato 2026-06-12, **fix 2026-06-12**) — `claim_item` setta `premium_last_unlock_at = now()` (`20260605230000_premium_daily_unlock_utc.sql` L74), ma né `cancel_claim` né `expire_pending_claims` lo azzeravano: i non-premium venivano rimborsati (+1 Key), i premium perdevano lo sblocco del giorno anche se lo scambio saltava per colpa dell'owner. **Fix:** migration `20260613150000_premium_unlock_refund_on_failed_claim.sql` ridefinisce `cancel_claim` e `expire_pending_claims` così che, nel ramo simmetrico al refund della Key (`ELSIF` premium), azzerino `premium_last_unlock_at` **solo se la claim è stata creata nella stessa data UTC** (`(v_claim.created_at AT TIME ZONE 'UTC')::date = (now() …)::date`). La guardia "ancora in giornata" evita di clobberare lo sblocco di una claim odierna quando si annulla una claim di un giorno precedente, e di regalare un secondo sblocco quando la scadenza (finestra 3 giorni) cade in un giorno diverso. `confirm_pickup` (successo) non tocca lo sblocco — corretto. Verificato col simulatore (`sim/src/premium-unlock-check.ts`, 13/13 PASS: give-up & owner-withdraw stesso giorno rimborsano, guardia cross-day non clobbera, expire same-day rimborsa) + `smoke.ts` verde. ✅ **Deployato 2026-06-12** (`npx supabase db push` — migration `20260613150000` applicata sul DB remoto).

---

## 3. Mobile (Capacitor / iOS / Android)

> Architettura attuale: `capacitor.config.ts` usa `server.url = https://rekey.city` → l'app nativa è un **wrapper che carica il sito live**. Da valutare per il rischio rifiuto App Store (Apple 4.2 "minimum functionality").

- [x] ✅ 🟠 **Push notifications Android — FCM configurato end-to-end** (BUG-23, **fatto 2026-06-12**) — progetto Firebase **`re-key-a9b42`** creato; entrambe le credenziali in posto. **Resta solo il test su device reale** (🔒 dietro la firma di release, §3) e **iOS** (🔒💸 sotto).

  **✅ Già fatto (lato progetto, 2026-06-05):** package allineato a `app.re_key.exchange` (Android+iOS), permesso `POST_NOTIFICATIONS`, plugin `@capacitor/push-notifications`, hook `usePushNotifications`, RPC `register_device_token` (BUG-24), funzione `send-push-notification` (FCM HTTP v1, deployata in prod), trigger DB `notifica→push`, `build.gradle` applica il plugin Google se trova `google-services.json` (file **non** gitignorato → la CI lo usa in automatico).

  **✅ Fatto (2026-06-12):**
  1. Progetto Firebase **`re-key-a9b42`** creato (FCM gratis).
  2. App Android registrata con package `app.re_key.exchange` → `google-services.json` **committato** in `android/app/` (commit `ca9a6a2`, pushato su `main` → APK ribuildato col plugin Google attivo).
  3. Service account → chiave privata generata → impostata come secret Supabase **`FIREBASE_SERVICE_ACCOUNT_JSON`** (`project_id: re-key-a9b42`, verificato che combaci col `google-services.json`).
  4. `send-push-notification` già live in prod (i secret sono iniettati a runtime → nessun redeploy necessario). Catena server-side completa: `register_device_token` → notifica DB → trigger → FCM.

  **👉 Resta da fare:** installare l'APK ribuildato su un device Android reale e verificare la ricezione (il test pieno è 🔒 dietro la **firma di release**, §3).

- [ ] 🟠 🔒💸 **Push notifications iOS — APNs** (BUG-23, parte iOS) — richiede **Apple Developer**: in Firebase → Cloud Messaging carica una **APNs auth key** (creata su Apple Developer), abilita la Push capability in Xcode + entitlement `aps-environment`. Lo stesso `send-push-notification` instrada anche iOS via FCM → nessun codice in più, solo le credenziali.
- [x] ✅ 🟠 **Deep-link return per login nativo** (BUG-14, codice 2026-06-11) — **risolto via custom URL scheme** `app.re_key.exchange://auth-callback` (scelto al posto di Universal/App Links perché *non* richiede Apple Developer né keystore firmato — gli stessi item ancora bloccati). Fatto:
  - `src/lib/nativeAuth.ts`: listener `App.addListener('appUrlOpen', …)` che completa la sessione — gestisce sia il flusso **implicit** (`#access_token`/`refresh_token` → `setSession`, lo stesso che l'app usa sul web) sia **PKCE** (`?code` → `exchangeCodeForSession`); chiude l'in-app Browser; inizializzato in `main.tsx`.
  - `Login.tsx`: su native il magic-link usa il deep link come `emailRedirectTo`, e Google OAuth parte nel **browser di sistema** (`@capacitor/browser`, `skipBrowserRedirect`) — Google blocca l'OAuth nelle WebView.
  - Scheme registrato in `AndroidManifest.xml` (intent-filter) + `ios/.../Info.plist` (`CFBundleURLTypes`). Plugin `@capacitor/app`+`@capacitor/browser` aggiunti (la CI fa già `cap sync`). Build + tsc ✓.
  - Template `public/.well-known/{apple-app-site-association,assetlinks.json}` (+ README) per il futuro upgrade a Universal/App Links, con segnaposto `__APPLE_TEAM_ID__` / `__ANDROID_SHA256_CERT_FINGERPRINT__`.
  - ✅ Redirect URL `app.re_key.exchange://auth-callback` aggiunto agli allowed **Redirect URLs** di Supabase (Auth → URL Configuration) il 2026-06-12. **Test su device reale** resta 🔒 dietro la firma di release.
- [ ] 🟠 🔒 💸 **Firma di release** — le pipeline producono build **non firmate** (`assembleDebug` su Android, `CODE_SIGNING_ALLOWED=NO` su iOS). Per la pubblicazione servono keystore Android (AAB firmato) + certificati/provisioning iOS (richiede Apple Developer).
- [ ] 🟡 **Decisione architetturale** — valutare se restare "wrapper remoto" (`server.url`) o bundlare gli asset (`webDir`) per ridurre il rischio rifiuto store e abilitare l'offline.

---

## 4. Email & deliverability

- [x] ✅ 🟠 **Cablare le email transazionali** (2026-06-09) — **FATTO e deployato.** Resend API key (`emails:send`) impostata come secret `RESEND_API_KEY`. Pipeline: trigger `trg_dispatch_email` su `notifications` (migration `20260613000000`) → edge function `send-transactional-email` (proof-of-trigger, dedup `email_send_log` + `Idempotency-Key`, rispetta `suppressed_emails`) → Resend. Tipi emailati: `claim_request`, `pickup_reminder_day1/day2`, `keys_purchased` (notifica inserita da `payments-webhook` al checkout). Il worker `process-email-queue` resta dormiente (scelta: invio diretto come `auth-email-hook`). Verificato: send diretto `delivered` + probe funzione + OTP magic-link ok.
- [ ] 🟡 **Irrigidire il DMARC** — oggi `p=none` (solo monitoraggio). Dopo qualche settimana di reputazione del dominio, passare a `p=quarantine` poi `p=reject`. Record: `_dmarc.rekey.city`.
- [ ] 🟡 **Reputazione dominio nuovo** — `rekey.city` e' nuovo; con Yahoo/alcuni provider la consegna puo' richiedere qualche giorno di "warm-up" (SPF+DKIM+DMARC gia' a posto).

---

## 5. Privacy & dati

- [x] ✅ **BUG-22a — coordinate esatte** (2026-06-05): risolto. `items.latitude/longitude` ora sono un punto **sfocato con offset random 300–500 m** (stabile, generato una volta); le coordinate esatte stanno in `item_locations` (solo service-role); l'owner legge le esatte via RPC per l'edit. Mappa e filtro distanza usano automaticamente le coordinate sfocate.
- [x] ✅ **BUG-22b — visibilità item per stato** (2026-06-05): risolto. La SELECT pubblica ora mostra solo `available`/`in_negotiation`; l'owner vede tutti i propri; il claimer vede l'item che ha richiesto; admin vede tutto. Verificato con test RLS (anon→solo `available`, claimer→`available,claimed`, owner→tutti).

---

## 6. Performance & build (raccomandazioni)

- [x] ✅ 🟡 **Hero image in WebP** (2026-06-12) — `hero-pixel-city.png` (1529 KB, era stimato 487 KB) convertito in WebP q90 (`src/assets/hero-pixel-city.webp`, 248 KB); il `vite-plugin-image-optimizer` lo ricomprime a build (q65) → **asset spedito 113 KB** (−93%). PNG rimosso, import aggiornati in `HeroSection.tsx` + `NotFound.tsx`. Scelto WebP (non AVIF) per supporto universale anche nella WebView Capacitor. Visivamente identico (sfondo decorativo dietro overlay 50%).
- [ ] 🟡 **Paginazione del feed** — `useItems` carica tutti gli item `available` senza limite (`useLeaderboard` ha già `p_limit: 50`). ⚠️ **Catch architetturale:** `Index.tsx` filtra per categoria **e distanza** lato client su tutto il set (`filteredItems`); con paginazione a pagine di N un filtro distanza ("vicino a te") mostrerebbe una lista sparsa mentre item vicini restano in pagine non ancora caricate. Per farlo bene serve spostare i filtri (categoria + geo) server-side → decisione di prodotto, non un semplice cleanup perf.
- [x] ✅ 🟡 **Ridurre il chunk principale** (2026-06-12) — il chunk `index` è passato da **648 KB → 300 KB** (gzip 187→87 KB): in `vite.config.ts` aggiunti `manualChunks` per i vendor pesanti ma eager (`@supabase`→`supabase-vendor` 197 KB, `@radix-ui`→`radix-vendor` 142 KB, `@tanstack`→`query-vendor` 39 KB). Ora scaricano in parallelo e restano cache-stabili tra deploy (un edit a `translations.ts` non invalida più il chunk supabase). Warning >500 KB sul main chunk sparito.
- [x] ✅ 🟡 **Rimuovere `lovable-tagger`** (2026-06-12) — rimosso da `vite.config.ts`.
- [x] ✅ 🟡 **`npm audit fix`** (2026-06-12) — eseguito senza `--force`: 15 vuln → **0** (incl. la critica vitest <3.2.6). Solo `package-lock.json` toccato (nessun bump di dipendenze dichiarate in `package.json`); build + test + `npm test` (vitest 3.2.6) verdi.

---

## 7. Sicurezza — irrobustimenti (bassi/rimandati)

- [x] ✅ 🟡 **Rate limiting** (2026-06-12) — tabella `rate_limits` + RPC `check_rate_limit()` + pg_cron daily purge. Edge functions aggiornate (moderate-item: 10/min, geocode-search: 30/min, get-stripe-price: 20/min). Migration deployata; **edge functions deployate in produzione il 2026-06-09**.
- [x] ✅ 🟡 **Appeal spam** (2026-06-12) — la INSERT policy `Users create own appeals` ora oltre a `auth.uid() = user_id` verifica che la decisione referenziata appartenga all'appellante (`EXISTS` su `moderation_decisions`/`message_moderation_decisions` per `decision_kind`). Migration `20260613140000_security_hardening_appeals_storage.sql`. ⚠️ Deploy manuale: `npx supabase db push`.
- [x] ✅ 🟡 **Storage `item-images`** (2026-06-12) — la INSERT policy di upload ora è **folder-scoped** (`(auth.uid())::text = (storage.foldername(name))[1]`), come UPDATE/SELECT. Il client carica già su `${user.id}/...` → non-breaking. Stessa migration `20260613140000`.
- [x] ✅ 🟡 **send-push** (2026-06-12) — `send-push-notification` ora usa `notif.link` **verificato dal DB** (non più il `link` arbitrario della richiesta), mantenendo il guard "solo path interni". ⚠️ Deploy manuale: `npx supabase functions deploy send-push-notification`.

---

## 8. Observability (Area N — non ancora auditata a fondo)

> **Area N auditata (2026-06-05):** aggiunto logging d'errore alle funzioni "soldi" mute (`create-checkout`/`create-portal-session`) + tolto il leak di `error.message`. Il resto richiede servizi esterni → sotto.
- [x] ✅ 🟠 **Error tracking** (2026-06-12) — tabella `client_errors` con RLS + `ErrorBoundary.tsx` che logga errori nel DB.
- [x] ✅ 🟠 **Alerting fallimenti cron** (2026-06-12) — pg_cron daily job che controlla fallimenti nelle ultime 24h e invia alert via Resend.
- [x] ✅ 🔴 **`check_cron_failures()` ROTTO — alerting non parte** (fix 2026-06-11, ✅ deployato — migration `20260613000001` applicata sul DB remoto) — la query leggeva `jrd.job_name`/`jrd.error` (inesistenti in pg_cron). Fix in `20260613000001_fix_retention_and_cron_alerting.sql`: `from cron.job_run_details jrd join cron.job j using (jobid)` + `j.jobname`/`jrd.return_message`, e corretto il `limit 10` (limitava l'aggregato a 1 riga). **Trovato un 2° bug latente**: il `body := …::text` passato a `net.http_post` (che vuole `jsonb`) — mai colpito prima perché il job crashava sul `json_agg`; ora `::jsonb`. Validato col simulatore (conta i failure + invia l'alert Resend). *Resta:* settare `app.resend_api_key`/`app.admin_email` (vedi sotto).
- [x] ✅ 🟠 **`purge_old_moderation_decisions()` ROTTO** (fix 2026-06-11, ✅ deployato — `20260613000001`) — `decided_at` → `created_at`. Stessa migration `20260613000001`. Validato dal sim (gira, 0 righe).
- [x] ✅ 🟠 **`purge_email_queue()` ROTTO** (fix 2026-06-11, ✅ deployato — `20260613000001`) — riscritta in `20260613000001`: cicla sulle 4 code (`transactional_emails(_dlq)`, `auth_emails(_dlq)`), per ciascuna purga `pgmq.q_<nome>` per `enqueued_at < now()-72h`, **guardata da `to_regclass`** così una coda assente è un no-op invece di un crash. No-op finché le code restano dormienti; corretta quando si adotterà un worker. Validato dal sim.
- [x] ✅ **Logging edge function** — coperte le funzioni critiche; le pubbliche di lettura (`get-stripe-price`/`geocode-search`) restano leggere (accettabile).
- [ ] 🟡 **Monitoraggio DLQ email** — code `auth_emails`/`transactional_emails` + `_dlq` esistono ma **vuote/dormienti**: le email transazionali (§4) inviano in modo diretto via `send-transactional-email`, senza coda. Gli esiti stanno in `email_send_log` (status `sent`/`failed`/`suppressed`). Nulla da monitorare nelle DLQ finché non si adotta il worker.
- [x] ✅ 🟡 **Alerting cron — salvare i secret in Vault** (2026-06-12) — `check_cron_failures()` (dal `20260613120000`) legge `resend_api_key` e `admin_email` da **Supabase Vault** (fallback GUC per retrocompat). ⚠️ `ALTER DATABASE postgres SET app.*` **non funziona** su Supabase (`42501: permission denied to set parameter` — il ruolo `postgres` non è superuser). ✅ Entrambi i secret salvati in Vault il 2026-06-12 (via `vault.create_secret`/`update_secret`). Rotazione futura: `vault.update_secret(id, '<new>')`.

---

## 9. Fix cosmetici (BUG-8) ✅ FATTO (2026-06-05)

- [ ] **Variante bump per card tinte** — le card con sfondo tinto (balance e banner premium in `KeyShop.tsx`, card premium-attivo in `Premium.tsx`, box consenso in `Checkout.tsx`) sono rimaste `ui-card`/`Card`: il `background: hsl(var(--card))` di `.panel-bump*` sovrascriverebbe la tinta (CSS custom non-layered vince sulle utility Tailwind). Se si vuole il bump anche lì, serve una variante senza background (es. `.panel-bump-tinted`) o spostare la tinta su un layer interno. Nota: mai impilare `panel-bump` con `ui-card`/`<Card>` shadcn (il box-shadow di `.ui-card`, definito dopo in `index.css`, vince a riposo).
- [x] ✅ `geocode-search` — User-Agent aggiornato a `RE-KEY/1.0 (+https://rekey.city)`.
- [x] ✅ `useItemClaim.ts` — gestione `premium_daily_limit_reached` unificata (il branch era oscurato dal match esatto → la rejection server/race veniva ingoiata in silenzio; ora toast+refresh per entrambi i percorsi).
- [x] ✅ Chiamate dirette a Nominatim dal browser (erano **5**, non 1) tutte instradate via `geocode-search` (aggiunta modalità **reverse** lato server). Nessun `nominatim.openstreetmap.org` rimasto in `src/`.

---

## 10. Aree audit ancora da fare

- [x] ✅ **Area L — i18n & accessibilità** (2026-06-05): chiavi allineate (312, 0 mancanti), persistenza lingua + `<html lang>`, `aria-label` switcher, rimosse 130 chiavi morte `call.*`, aggiunta `profile.someone_claimed`, data Leaderboard locale-aware. **Resta BUG-27** ↓.
- [x] ✅ **BUG-27 — Stringhe italiane hardcoded** (2026-06-12) — Tutti i file aggiornati con `useI18n()` + `t()`: AppealDialog, PublishItem, Header, Index, AdminAppeals, ItemDetail, Profile, Premium. ~35 chiavi × 5 lingue. Build ✓.
- [x] ✅ **Area M — Data integrity & config** (2026-06-05): FK/cascade interni ok, indici hot-path ottimi, config allineata. **BUG-29 fixato** (la cancellazione account ora cancella davvero tutti i dati via `delete_user_data`). 
- [x] ✅ **Hardening FK→auth.users** (2026-06-12) — migration con `DROP CONSTRAINT IF EXISTS` + `ADD CONSTRAINT ... ON DELETE CASCADE` per tutti i FK verso `auth.users`. Deployata ✅.
- [ ] 🟠 **Area N — Observability**: vedi sezione 8.

---

## 11. Housekeeping

- [x] ✅ 🟠 **GitHub Actions su Node 20 deprecato** (fix 2026-06-11, ⏳ push su main = test/deploy) — `deploy.yml`: `checkout@v4`→`v5`, `setup-node@v4`→`v5`, `cloudflare/wrangler-action@v3`→`v4` (node24; `wranglerVersion` resta pinnato a `4.98.0` quindi il cambio di default di v4 non lo tocca). `build-apk.yml`: `upload-artifact@v4`→`v7` (node24); checkout/setup-node/setup-java erano già su v5. Il push su main è esso stesso il test (auto-deploy).
- [x] ✅ 🟡 **Rigenerare `src/integrations/supabase/types.ts`** (2026-06-11) — rigenerato da `npx supabase gen types typescript --linked` (1310→1695 righe, 36 tabelle). Ora include `client_errors` (l'errore `tsc` su `ErrorBoundary.tsx` è risolto) e `content_reports`/`action_content_report` (prima aggiunti a mano). Build ✓. *Nota:* restano 13 errori `tsc` pre-esistenti e indipendenti (chiavi duplicate in `translations.ts`, `AdminAppeals.tsx`) — non bloccano il build Vite.
- [x] ✅ 🟠 **13 errori `tsc` pre-esistenti** (2026-06-11) — risolti, `tsc --noEmit` ora pulito + build ✓:
  - `AdminAppeals.tsx:91` — era un **bug a runtime**, non solo tipi: `const tabLabel = (t: typeof tabs[number]) => …` oscurava la funzione i18n `t()`, così `tabLabel("pending")` chiamava una **stringa** come funzione → `TypeError` → pagina ricorsi admin in crash. Fix: parametro rinominato `tab`.
  - `translations.ts` (10 × TS1117) — chiavi duplicate (`premium.active`, `premium.manage`) ripetute nei 5 blocchi lingua; rimossa la prima occorrenza (blocco keyShop), tenuta la seconda che già vinceva → nessun cambio di UI.
- [ ] 🟡 **Ragione sociale / dati legali** — placeholder `[DA COMPLETARE]` presenti in Terms.tsx, Checkout.tsx (identità venditore) e Privacy.tsx. Da compilare con ragione sociale, indirizzo, email privacy prima del go-live.
- [ ] 🟡 **File "fantasma" nella cartella padre** — `C:\Users\djlor\Desktop\Claude\{package.json, vite.config.ts, vitest.config.ts}` sono **fuori dal repo** e sembrano accidentali (causavano il fallimento dei test, ora aggirato con `root: __dirname`). Valutare di eliminarli.
- [ ] 🟡 **Revocare il Cloudflare API token** condiviso per aggiungere il DMARC, se non più necessario.
- [ ] 🟡 **Setup Stripe LIVE** (vedi sezione 2) — promemoria pre-go-live.
- [x] ✅ 🟡 **`unreadCount` notifiche sottostimato oltre le 50** (2026-06-12) — `useNotifications.ts` ora calcola il badge da una **query count server-side** dedicata (`select count head + .eq('read', false)`), invalidata da realtime/mark-as-read insieme alla lista. La lista resta `.limit(50)` (paginazione "carica altre" rimane un follow-up opzionale, non più bloccante per la correttezza del badge).
- [x] ✅ 🟡 **Codice morto e rotto: `purchaseKeys`** (2026-06-12) — rimossa la mutation `purchaseKeys` (e gli import `useMutation`/`useQueryClient` ormai inutili) da `useUserKeys.ts`. Chiamava `add_user_tokens` dal client, ma `20260605180000_lock_key_minting_rpcs.sql` ne ha revocato l'EXECUTE a `authenticated` → sarebbe sempre fallita con permission denied. Era inutilizzata; il flusso reale passa da Stripe checkout.
- [x] ✅ 🟡 **Prezzo mostrato in valuta diversa da quella addebitata** (2026-06-12) — `lib/currency.ts` ora ritorna **sempre EUR** (`{ symbol: "€", label: "0,99 €" }`), allineato alla valuta effettiva di addebito Stripe. Eliminate le label fuorvianti `$0.99 / £0.99 / ¥150` (problema di trasparenza consumer EU). Firma invariata → nessun call site toccato (`ItemCard`, `KeyShop`, `Checkout`).
- [x] ✅ 🟡 **`useSubscription` non filtra `environment`** (2026-06-12) — `useSubscription.ts` ora filtra `.eq("environment", getStripeEnvironment())` (env incluso anche nella query key), così un record sandbox non maschera più lo stato live in UI.

---

## 13. Simulatore di piattaforma (`sim/`)

> Tool di load/functional testing che genera migliaia di account sintetici contro lo
> **schema di produzione reale** (92 migration su PGlite, RPC vere, RLS e privilegi di
> ruolo applicati). Vedi [`sim/README.md`](../sim/README.md). Produce report HTML/CSV/JSON
> con KPI economici, calibrazione reward e bug. Eseguito la prima volta il 2026-06-10.

- [ ] 🟠 **Drift migration: catena non rigiocabile da zero** (sim) — 3 file falliscono se si replayano le migration su un DB pulito, per firme di funzione errate in GRANT/REVOKE/COMMENT (documentato in `sim/src/compat.ts`):
  - `20260601200000_rebrand_token_to_key_aliases.sql` — `add_user_keys` wrappa `add_user_tokens(uuid,int,jsonb)` ma **nessuna migration crea l'overload a 3 arg**; i GRANT/COMMENT puntano a `(uuid,integer)`.
  - `20260605120000_stripe_webhook_idempotency.sql` — GRANT/COMMENT su `credit_keys_for_stripe_event(text,uuid,integer)` mentre la funzione ha 4 arg.
  - `20260605180000_lock_key_minting_rpcs.sql` — REVOKE/GRANT su `add_user_keys(uuid,integer)` inesistente.
  > Probabile causa: oggetti creati out-of-band o file editati dopo l'applicazione. Allineare le firme così il DB è ricreabile da zero (utile per i nuovi ambienti).
- [x] ✅ 🟠 **Refund/chargeback path ROTTO** (fix 2026-06-11, ✅ deployato 2026-06-12) — risolto in `20260613000002_refund_key_ledger.sql`: nuova tabella ledger **`key_credits`** (user_id, amount, stripe_charge_id, stripe_event_id, revoked_at) con RLS (l'utente legge i propri, solo service_role scrive). `credit_keys_for_stripe_event` ora popola il ledger + accredita il saldo (upsert inline, idempotente per event_id); `revoke_keys_for_charge_event` somma le chiavi del charge, decrementa il saldo (clamp a 0, **niente** scrittura su `token_burns`/pool premi) e marca le righe revocate (idempotente sui doppi eventi dispute). Validato col simulatore: credit→saldo 10, refund→saldo 0, secondo dispute→0. ✅ **Il glue del webhook è stato sanato in BUG-33 (§2) e il sim ora lo esercita** (mirror `sim/src/stripeWebhook.ts` + `refund-check.ts`). *Nota drift:* la catena resta non rigiocabile da zero (la migration di fix gira troppo tardi per sanare i GRANT storici su firme errate — vedi item sotto); il fix corregge la **correttezza funzionale** in prod.
- [x] ✅ **Cron rotti** — vedi §8 (`check_cron_failures`, `purge_old_moderation_decisions`, `purge_email_queue`): tutti trovati dal simulatore.
- [ ] 🟡 **Calibrazione reward classifica** (sim) — il policy lab conferma che il modello attuale `Pool = max(floor(β·NetBurned), BaseFloor)` con **β=0.5** tiene l'indice deflazionario ben sotto 1 (~0.3–0.7 negli scenari testati). β fino a ~0.75 resta deflazionario; β=1.0 lo sfora. Tenere β≤0.5 come scelta conservativa; rivalutare su dati reali. Tabella completa in `sim/output/<config>/report.html`.
- [ ] 🟡 **`recompute_clusters` — watch-item di scalabilità** (sim) — il job di clustering giornaliero fa un self-join O(celle²) su `tmp_cellact` con `km_distance()` per ogni coppia (`20260601090100`, ~righe 86-94). Nella simulazione **non fallisce** (gira correttamente), ma è il candidato naturale a diventare un hotspot al crescere degli utenti attivi. Da profilare su dati reali; eventualmente indicizzare per cella / limitare il raggio con un pre-filtro a griglia.
- [ ] 🟡 **Limite ambientale PGlite del simulatore** (sim) — il simulatore tocca un `stack depth limit exceeded` di PGlite (Postgres in WASM) intorno a ~2000+ account totali (stesso punto a 2MB e 4MB → una query la cui profondità scala coi dati supera comunque lo stack WASM). **Non è un bug della piattaforma** (Postgres reale ha stack più ampio), ma limita la singola run. Mitigato col **checkpoint del report ogni 10 giorni** (l'ultimo report sano resta su disco) e con una config a crescita ridotta (`extended-90d`) per l'arco completo. Per run più grandi: valutare Postgres reale invece di PGlite, o partizionare la run.
- [x] ✅ 🔴 **BUG-34 — `items_status_check` regredito: scadenza/cancellazione claim ROTTE in prod** (trovato 2026-06-12 indagando lo stop di `smoke.ts`, **fix 2026-06-12, ✅ deployato 2026-06-12** — migration già applicata sul DB remoto) — `20260613000003_content_reports.sql` (P1-10, deployata 2026-06-11) ha ridefinito `items_status_check` aggiungendo `'removed'` ma **eliminando `'pickup_failed'` e `'withdrawn'`** che il vincolo precedente (`20260515191117`) ammetteva e che funzioni vive impostano tuttora:
  - `expire_pending_claims()` → `items.status = 'pickup_failed'`;
  - `cancel_claim()` → `'pickup_failed'` / `'withdrawn'`.
  - **Effetto in prod (dal 2026-06-11):** ogni UPDATE viola il CHECK e l'intera funzione fa rollback. Il cron `expire-pending-claims` (ogni 5') **crasha ad ogni run** → le claim il cui owner non risponde **non scadono mai**, l'item resta bloccato in `in_negotiation` per sempre e il claimer **non viene mai rimborsato** la Key (e i premium perdono lo sblocco); `cancel_claim` lancia sui rami che marcano l'item pickup_failed/withdrawn; `republish_item` (accetta solo `pickup_failed`/`withdrawn`) resta morto.
  - **Fix:** `20260613110000_fix_items_status_check_regression.sql` ridefinisce il vincolo come **unione** dei due intenti (tiene `removed`). Trovato dal simulatore (`expire_pending_claims` sollevava `items_status_check violation`); ora `smoke.ts` passa end-to-end (claim2 → `cancelled/owner_no_response`, item → `pickup_failed`, republish OK). ✅ **Deployato 2026-06-12** (migration già applicata sul DB remoto).
- [ ] 🟡 **Estendere il simulatore** — non coperti (vivono fuori dal DB): filtri di moderazione testo (`_shared/text-filters.ts`), UI checkout Stripe, flussi auth email reali. Valutare test E2E separati per questi.

---

## 12. Conformità legale UE (GDPR / ePrivacy / DSA / AI Act / consumatori)

> **Fonte:** `ReToken_Analisi_Legale_UE.pdf` (legal review, 5 giu 2026). Piano verificato **punto su punto contro il codice attuale** il 2026-06-05.
> **Legenda stato:** ✅ già conforme/fatto · 🟡 parziale · ❌ da fare · 📄 documento/contrattuale (fuori dal codice).
> Priorità legale: 🔴 **P0** = bloccante pre-lancio · 🟠 **P1** = settimane · 🟡 **P2** = medio termine.
>
> **Nota:** l'hardening del 5 giu 2026 (RLS lock, moderazione server-side, fuzzing coordinate, cancellazione completa, idempotenza Stripe) ha **già chiuso 2 dei P0** della review (cancellazione account, coordinate esatte). I gap residui sono in gran parte **contenuti legali + UI/UX + documenti**, non architettura.

### P0 — Bloccanti (pre-lancio / promozione)

- [x] 🔴 ✅ **P0-1 — Informativa Privacy** (GDPR artt. 12-14) — **FATTO in codice (5 giu)**: pagina `src/pages/Privacy.tsx` + route `/privacy` + link nel footer (`Index.tsx`) e nella schermata di accesso (`Login.tsx`). Testo redatto sui trattamenti reali (finalità, basi, destinatari Supabase/Stripe/Google/OSM, trasferimenti, retention, diritti, art. 22, minori). **Residuo manuale:** validazione legale/DPO, compilare `[DA COMPLETARE]` (ragione sociale/indirizzo, e-mail privacy), localizzazione (→ P2-19).
- [x] 🔴 ✅ **P0-2 — Termini di Servizio** (DSA art. 14) — **FATTO in codice (5 giu)**: pagina `src/pages/Terms.tsx` + route `/terms` + link nel footer; **checkbox di accettazione obbligatoria** al signup in `Login.tsx` (gating sia su magic-link sia su Google). Contenuti: regole/moderazione, contenuti vietati, ricorsi/Appelli, natura Key, Premium, premi, contatto. **Residuo manuale:** validazione legale, `[DA COMPLETARE]`, localizzazione (→ P2-19); valutare la registrazione del consenso lato server (timestamp/versione T&C).
- [x] 🔴 ✅ **P0-3 — Consenso geolocalizzazione + banner consensi** (ePrivacy art. 5(3)) — **FATTO in codice (5 giu)**: store di consenso `src/lib/consent.ts` (localStorage + eventi) + `ConsentProvider`/`useConsent` (`src/contexts/ConsentContext.tsx`) + `ConsentBanner.tsx` (banner globale + dialog "Personalizza" con categorie Essenziali/Geo/Preferenze/Notifiche) + voce "Cookie e consensi" nel footer. **Tutte e 6 le chiamate `navigator.geolocation` ora gateate** dietro il consenso (`Index.tsx` ×2, `ItemsMap.tsx`, `useDefaultUrbanArea.ts`, `geoCountry.ts`, `PublishItem.tsx`): senza consenso si apre il dialog o il fallback indirizzo, mai il prompt nativo. **Residuo:** gateare la registrazione push (`usePushNotifications`) dietro `notificationsAllowed()` e il write `rekey.leaderboard.urbanAreaId` dietro `preferencesAllowed()` (piccoli follow-up).
- [x] ✅ **P0-4 — Mascheramento posizione** (GDPR art. 5(1)(c)) — **FATTO** (2026-06-09). Coordinate sfocate 300–500 m (mig. `20260605270000`) + ora anche **l'indirizzo testuale è mascherato**: `items.address` contiene solo zona/quartiere (da `short_label`); l'indirizzo completo (civico/via) va in `item_locations.full_address` (service-role only). `get_item_full_address()` lo rivela **solo al proprietario e al claimer attivo** (claim pending) — per coordinare il ritiro. Verificato: owner ✓, claimer ✓, stranger → NULL ✓.
- [x] ✅ **P0-5 — Cancellazione account completa** (GDPR art. 17) — **FATTO** (BUG-29). `delete_user_data` cancella tutte le tabelle + annulla gli abbonamenti Stripe prima di `auth.admin.deleteUser`. *Residuo minore:* avatar in Storage non cancellati (valutare); i log di soppressione email di norma si conservano.
- [x] ~~**P0-6 — Age-gate**~~ — **Rimosso dal backlog** (non richiesto).
- [x] ✅ **P0-7 — Checkout Key: rinuncia al recesso + info precontrattuali** (Dir. 2011/83, 2019/770) — **FATTO** (2026-06-09). Aggiunto step di consenso pre-checkout con: riepilogo ordine (quantità, sconto, totale), info sulla natura delle Key (valuta interna, non moneta, non trasferibili, restituite se ritiro fallisce), identità del venditore, checkbox di consenso all'esecuzione immediata e rinuncia espressa al recesso di 14 gg con nota legale art. 59 co. 1 lett. a) D.Lgs. 206/2005. Tradotto in 5 lingue.
  - ⚠️ **Residuo**: la ragione sociale del venditore è un placeholder `[DA COMPLETARE]` — da compilare prima del go-live.
- [x] ✅ **P0-8 — DPIA** (GDPR art. 35) — **FATTO** (2026-06-12). Documento completo in inglese: `docs/DPIA.md` + pagina HTML `/dpia` con link nel footer. Copre: assessment dei rischi, flussi dati, misure tecniche e organizzative, valutazione AI moderazione, geolocalizzazione, trasferimenti extra-UE, procedura breach, diritti degli utenti. Da rivedere prima del go-live su larga scala.

### P1 — Alta priorità (settimane)

- [x] ✅ **P1-9 — Export dati utente** (GDPR artt. 15/20) — **FATTO** (2026-06-09). Bottone "Scarica i miei dati" in `Profile.tsx` (sezione Account, sopra "Elimina account") → edge function `export-user-data` (auth + service-role internamente) → JSON con tutto: profilo, balances, items (con `item_locations` esatte per i propri), claims (made/received), messaggi inviati, like, watchers, domande, punti, key_burns, monthly_winners, subscriptions, notifiche, ricorsi/decisioni di moderazione. Simmetrico a `delete_user_data` (BUG-29). i18n × 5 lingue.
- [x] ✅ 🟠 **P1-10 — Motivazione moderazione + Notice&Action** (2026-06-12 parziale, **completato 2026-06-11**) — ✅ `moderate-item` produce `reason`+`category` e logga ogni decisione (`moderation_decisions`). ✅ Pagina DSA `ModerationDSA.tsx` con route `/moderazione-info` + link nel footer + chiavi `dsa.*` in 5 lingue. ✅ **Notice & Action (DSA art. 16)**: tabella `content_reports` + RLS + dedup (mig. `20260613000003`), edge function `report-content` (auth + rate-limit + validazione target + blocco self-report), `ReportDialog.tsx` riusabile con pulsante "Segnala" su annunci e Q&A in `ItemDetail.tsx`, area admin `AdminReports.tsx` (`/admin/reports`) con RPC `action_content_report` (rimuovi/archivia), sezione "Le mie segnalazioni" nel Profilo, chiavi `report.*`/`admin.reports_*`/`profile.my_reports*` in 5 lingue. ✅ **Statement of reasons (DSA art. 17)**: notifica `moderation_action` (→ email via pipeline esistente) con regola violata + indicazione automatizzata/umana + mezzi di ricorso (link `/appeals`), recapitata sia per i blocchi automatici (`moderate-item`, automated=true, con guard anti-spam 10') sia per le rimozioni manuali da segnalazione (RPC, automated=false). ✅ **Deployato (2026-06-11)**: migration `db push` (tutte applicate) + edge function `report-content`, `moderate-item`, `send-transactional-email`. ⚠️ `types.ts` resta stantio (vedi §11): `content_reports` + `action_content_report` aggiunti a mano per ora.
- [x] ✅ 🟠 🟡 **P1-11 — Ricorsi allineati a DSA art. 20** (2026-06-12) — **PARZIALE**: esistono Appeals/AdminAppeals/moderation_appeals. ✅ Pagina DSA dedicata con route /moderazione-info. Allineare: tempistiche dichiarate, garanzia di revisione umana (non solo automatizzata), esito motivato. (Collegato a TODO §7 "Appeal spam — ownership check".)
- [x] ✅ 🟠 ❌ **P1-12 — Informativa moderazione IA + revisione umana** (2026-06-12) — **FATTO**. Pagina `ModerationDSA.tsx` con disclosure IA + revisione umana, link nel footer, route `/moderazione-info`, chiavi `dsa.*` in 5 lingue. (AI Act art. 50 applicabile dal 2 ago 2026.)
- [x] ✅ 🟠 ❌ **P1-13 — Policy di retention + job di cancellazione** (2026-06-12) — **FATTO**. 7 pg_cron jobs per cancellazione dati: notifications (90gg), moderation_decisions (180gg), email_queue (30gg), rate_limits (daily purge), client_errors (90gg), cron alerting. Migration deployata ✅.
- [ ] 🟠 📄 **P1-14 — DPA fornitori + trasferimenti** (art. 28; capo V) — **contrattuale**. ✅ Geocoding già proxato server-side (`geocode-search`/Photon; nessuna chiamata diretta Nominatim dal browser). Restano: firmare DPA con Supabase/Stripe/Google, verificare hosting UE + SCC/DPF.
- [ ] 🟠 📄 **P1-15 — Registro dei trattamenti** (art. 30) — **da redigere** (la Parte 1 della review è la base).
- [x] 🟠 🟡 **P1-16 — Premium: rinnovo + reminder + disdetta** (2026-06-12) — **PARZIALE**. ✅ `Premium.tsx` mostra prezzo, data di rinnovo/fine, "Disdici quando vuoi", disdetta via Stripe Customer Portal. ❌ Mancano: reminder pre-rinnovo (**sbloccato** dal 2026-06-09: Resend key attiva, vedi §4 — resta da implementare), recap precontrattuale + link ai T&C, verifica che il portale soddisfi il "pulsante di disdetta" facilmente accessibile. i18n in 5 lingue (BUG-27) ✅.
- [ ] 🟠 📄 **P1-17 — Regolamento leaderboard + parere manifestazioni a premio** — redigere regolamento (criteri, periodo, premi, anti-abuso); far valutare a un legale la qualificazione IT (DPR 430/2001) e gli equivalenti DE/FR/ES; garantire una via di partecipazione **senza obbligo d'acquisto**.

### P2 — Medio termine (strutturali)

- [ ] 🟡 📄 **P2-18 — DPO/referente privacy + procedura data breach** (artt. 33-34) — governance.
- [ ] 🟡 ❌ **P2-19 — Localizzare i testi legali per paese** (incl. **Impressum** per la Germania) — dipende da P0-1/P0-2. *Dove:* i18n + pagine legali.
- [x] ✅ 🟡 🟡 **P2-20 — Blindare la natura closed-loop delle Key** (2026-06-12) — **FATTO**. Sezione 5 T&C aggiornata con 4 chiavi i18n closed-loop in 5 lingue: valuta interna, closed-loop, no cash refund, returned on failed pickup.
- [ ] 🟡 ✅ **P2-21 — Sicurezza** (art. 32) — base solida (RLS, lock policy, moderazione server-side, idempotenza Stripe). Restano i rate-limit e gli irrobustimenti già elencati in TODO §7/§8.
- [x] ✅ 🟡 ❌ **P2-22 — Dashboard KPI di conformità** (2026-06-12) — **FATTO**. RPC `get_admin_compliance_kpis` + sezione KPI in `AdminDashboard.tsx`. Migration deployata ✅.

---

## 14. 🚦 Requirements to go LIVE — da affrontare prima del lancio

> **Cosa va qui:** lavori **non ancora fatti** che sono **fattibili adesso** (non bloccati da società/account esterni) ma che **devono essere chiusi prima di andare live**. Si possono affrontare in qualsiasi momento; sono i prerequisiti "nostri". Gli item bloccati da società/account esterni stanno invece nella §15.
> **Regola:** quando emerge un nuovo prerequisito di lancio che dipende solo da noi → aggiungilo qui. Quando è fatto → spostalo/spuntalo nella sua sezione tematica di riferimento.

- [x] 🟠 **P1-16 — Reminder pre-rinnovo Premium** (rif. §12) — **FATTO** (2026-06-14): migration `20260614000000_premium_renewal_reminder.sql` con RPC `send_premium_renewal_reminders()` + pg_cron daily job 09:00 UTC. Notifica `premium_renewal_reminder` → email via pipeline esistente. Idempotente (dedup 30gg). i18n × 5 lingue. ⚠️ Deploy manuale: `npx supabase db push` + `npx supabase functions deploy send-transactional-email`.
- [x] 🟠 📄 **P1-15 — Registro dei trattamenti** (art. 30, rif. §12) — **FATTO** (2026-06-14): documento completo in `docs/legal/REGISTRO_TRATTAMENTI.md`. Copre 10 attività di trattamento: account, oggetti, pagamenti, moderazione AI, geolocalizzazione, push, leaderboard, email, frodi, conformità fiscale. **Residuo:** compilare placeholder `[DA COMPLETARE]` (titolare, DPO) dopo costituzione società.
- [x] 🟠 📄 **P1-17 — Regolamento leaderboard** (rif. §12) — **FATTO** (2026-06-14): documento completo in `docs/legal/REGOLO_LEADERBOARD.md`. Copre: partecipazione automatica, calcolo punti, premi (1°/2°/3° posto + premi speciali), anti-abuso, trasparenza, protezione dati, legge italiana + DPR 430/2001. **Residuo:** compilare placeholder premi e contatti; parere legale raccomandato.
- [x] 🟡 ❌ **P2-19 — Localizzare i testi legali per paese** (incl. Impressum DE, rif. §12) — **FATTO** (2026-06-14): Privacy, Terms, DPIA tradotti in EN/DE/ES/FR con router i18n. Impressum DE creato. Footer aggiornato con link Moderation + Impressum.
- [x] 🟡 **Paginazione del feed** (rif. §6) — **FATTO** (2026-06-14): RPC `get_items_paginated()` con filtri server-side (categoria + distanza Haversine), paginazione cursor-based (created_at, id), `useInfiniteQuery` in `useItems`, infinite scroll via `IntersectionObserver` in `Index.tsx`. Fallback items preservati. ⚠️ Deploy: `npx supabase db push`.

---

## 15. 🔒 Bloccato fino al GO LIVE — richiede società / account esterni / decisione di lanciare

> **Cosa va qui:** cose che **non posso fare finché non sono pronto e deciso ad andare live**, perché richiedono una **società costituita** (pagamenti reali, dati legali del venditore), **account esterni a pagamento** (Apple Developer, Google Play), o vanno fatte **solo a ridosso del lancio** (warm-up dominio, revoca token). Non si toccano adesso: questa sezione è un **parcheggio** da riempire man mano che salta fuori qualcosa che ricade in questa categoria.
> **Regola:** se durante il lavoro emerge un blocco "serve la società / serve un account dev / si fa solo al go-live" → annotalo qui invece di lasciarlo sparso.

### Richiede società costituita / dati legali reali
- [ ] 🔴 💸 **Attivare Stripe in modalità LIVE** (rif. §2) — chiavi `sk_live`/`pk_live`, ricreare i price in live, webhook endpoint live + signing secret, secret live nelle env (Supabase functions + frontend). Richiede conto/identità aziendale verificata su Stripe. Il codice è già pronto end-to-end.
- [ ] 🔴 **Compilare i placeholder `[DA COMPLETARE]` nei documenti legali** (rif. §11, P0-7) — ragione sociale, indirizzo, email privacy, identità del venditore in `Terms.tsx`, `Privacy.tsx`, `Checkout.tsx`. Richiede la società registrata.
- [ ] 🟠 📄 **P1-14 — DPA fornitori + trasferimenti** (art. 28; capo V, rif. §12) — firmare i DPA con Supabase/Stripe/Google, verificare hosting UE + SCC/DPF. Contrattuale, in capo alla società.
- [ ] 🟡 📄 **P2-18 — DPO/referente privacy + procedura data breach** (artt. 33-34, rif. §12) — governance, in capo alla società.

### Richiede Apple Developer Program (💸 99 $/anno)
- [ ] 🟠 🔒 💸 **Login con Apple** (rif. §1) — pulsante già pronto e nascosto in `Login.tsx`; iscrizione Apple Developer → Service ID + key → provider `apple` in Supabase → ripristino bottone. (App Store 4.8 lo obbliga se offri altri social login.)
- [ ] 🟠 🔒 💸 **Push notifications iOS — APNs** (rif. §3) — caricare l'APNs auth key in Firebase, abilitare la Push capability + entitlement in Xcode. Nessun codice in più, solo credenziali.
- [ ] 🟠 🔒 💸 **Firma di release iOS** (rif. §3) — certificati + provisioning per build firmate (oggi `CODE_SIGNING_ALLOWED=NO`).

### Richiede Google Play / keystore di release
- [ ] 🟠 🔒 💸 **Firma di release Android + pubblicazione** (rif. §3) — keystore Android per l'AAB firmato (oggi `assembleDebug`), account Google Play per la pubblicazione. **Sblocca anche il test push Android su device reale** (rif. §3).

### Richiede app esterna (Meta)
- [ ] 🟡 🔒 **Login con Facebook** (rif. §1) — pulsante già pronto e nascosto in `Login.tsx`; creare l'app su Meta for Developers → provider `facebook` in Supabase (App ID + secret) → ripristino bottone.

### Da fare solo a ridosso / dopo il go-live
- [ ] 🟡 **Irrigidire il DMARC** (rif. §4) — `p=none` → `quarantine` → `reject` dopo qualche settimana di reputazione del dominio in produzione.
- [ ] 🟡 **Warm-up reputazione dominio** (rif. §4) — `rekey.city` è nuovo; la consegna con alcuni provider può richiedere giorni di warm-up una volta partito il traffico reale.
- [ ] 🟡 **Decisione architetturale wrapper vs bundle** (rif. §3) — `server.url` (wrapper remoto) vs `webDir` (asset bundlati) per ridurre il rischio rifiuto store / abilitare offline. Da decidere prima di sottomettere agli store.
- [ ] 🟡 **Revocare il Cloudflare API token** condiviso per il DMARC (rif. §11), se non più necessario.
