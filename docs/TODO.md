# RE-KEY — TODO / lavori futuri

**Ultimo aggiornamento:** 2026-06-05
**Scopo:** raccolta di tutto ciò che è stato individuato durante migrazione + audit ma **non ancora fatto** o **rimandato** (per scelta, perché richiede account esterni, o perché è una decisione di prodotto). I bug già risolti sono in [`BUG_AUDIT.md`](./BUG_AUDIT.md).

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
- [ ] 🟠 **Gestione rimborsi / chargeback** — non gestita: un acquisto rimborsato **mantiene le chiavi accreditate**. Aggiungere un handler `charge.refunded` (e/o `charge.dispute.created`) nel `payments-webhook` che revoca le chiavi/azzera l'accredito. (Decisione di prodotto: si vuole revocare o accettare la perdita?)
- [ ] 🟡 **Riuso cliente Stripe stabile** — alla ri-sottoscrizione dopo scadenza si può creare un customer duplicato. Salvare/riusare uno `stripe_customer_id` stabile per utente (minore, follow-up di BUG-4 già fixato).

---

## 3. Mobile (Capacitor / iOS / Android)

> Architettura attuale: `capacitor.config.ts` usa `server.url = https://re-token.app` → l'app nativa è un **wrapper che carica il sito live**. Da valutare per il rischio rifiuto App Store (Apple 4.2 "minimum functionality").

- [ ] 🟠 🔒 **Push notifications — attivare Firebase (Android) + APNs (iOS)** (BUG-23) — oggi **non funzionano su device reali**:
  - **Android:** manca `android/app/google-services.json` (il `build.gradle` logga *"Push Notifications won't work"*). Step: crea un progetto **Firebase**, scarica `google-services.json` in `android/app/`. (Permesso Android 13+ `POST_NOTIFICATIONS` ✅ già aggiunto.)
  - **iOS:** 🔒 manca l'entitlement `aps-environment` + la Push capability. Step: con Apple Developer crea una **APNs key**, abilita Push in Xcode, aggiungi `App.entitlements`.
  - Lato server è già pronto (`send-push-notification` verificato sicuro; `register_device_token` ✅ già fixato per BUG-24).
- [ ] 🟠 🔒 **Deep-link return per login nativo** (BUG-14) — su app nativa magic-link e Google OAuth **non completano la sessione**:
  - Magic link: il link email apre il **browser di sistema**, non l'app. Servono **Universal Links (iOS)** + **App Links (Android)**: hostare `public/.well-known/apple-app-site-association` e `assetlinks.json` su re-token.app + registrare i domini in Xcode/Manifest.
  - Aggiungere un listener `App.addListener('appUrlOpen', …)` che chiama `supabase.auth.exchangeCodeForSession(url)`.
  - Google OAuth: lanciarlo in **browser esterno** (`@capacitor/browser` / Custom Tabs / ASWebAuthenticationSession) — Google blocca l'OAuth dentro le WebView.
- [ ] 🟠 🔒 💸 **Firma di release** — le pipeline producono build **non firmate** (`assembleDebug` su Android, `CODE_SIGNING_ALLOWED=NO` su iOS). Per la pubblicazione servono keystore Android (AAB firmato) + certificati/provisioning iOS (richiede Apple Developer).
- [ ] 🟡 **Decisione architetturale** — valutare se restare "wrapper remoto" (`server.url`) o bundlare gli asset (`webDir`) per ridurre il rischio rifiuto store e abilitare l'offline.

---

## 4. Email & deliverability

- [ ] 🟠 **Cablare le email transazionali** — `enqueue_email` è infrastruttura **dormiente** (zero chiamanti; nel `payments-webhook` c'è un TODO). Oggi gli utenti ricevono solo notifiche in-app + la ricevuta Stripe. Da fare se si vogliono email di: conferma acquisto, nuova richiesta/claim, promemoria ritiro. (Inviare via Resend come fa `auth-email-hook`, oppure attivare il worker `process-email-queue` + relativo cron.)
- [ ] 🟡 **Irrigidire il DMARC** — oggi `p=none` (solo monitoraggio). Dopo qualche settimana di reputazione del dominio, passare a `p=quarantine` poi `p=reject`. Record: `_dmarc.re-token.app`.
- [ ] 🟡 **Reputazione dominio nuovo** — `re-token.app` è nuovo; con Yahoo/alcuni provider la consegna può richiedere qualche giorno di "warm-up" (SPF+DKIM+DMARC ✅ già a posto).

---

## 5. Privacy & dati

- [ ] 🔴 **BUG-22 — visibilità item + coordinate esatte** (decisione di prodotto) — la policy SELECT su `items` è `USING(true)`: **chiunque** (anche anonimo) legge **tutti** gli item di **ogni stato** (ritirati, falliti, ecc.) **incluse latitudine/longitudine esatte + indirizzo** (spesso casa dell'utente). Da decidere/implementare:
  1. limitare la SELECT pubblica agli stati visibili (`available`/`in_negotiation`) + policy "owner vede i propri" + admin;
  2. **arrotondare/sfocare le coordinate** per la vista pubblica e rivelare la posizione esatta **solo al claimer attivo** (coord pubblica arrotondata, o funzione claim-scoped).
  - Impatta mappa, profili pubblici, leaderboard → serve scelta di prodotto prima di toccare la RLS.

---

## 6. Performance & build (raccomandazioni)

- [ ] 🟡 **Hero image in WebP/AVIF** — `src/assets/hero-pixel-city.png` è 487 KB (l'asset più pesante spedito dopo il JS). Convertire in WebP/AVIF lossless (preserva il pixel-art) → ~250 KB risparmiati.
- [ ] 🟡 **Paginazione del feed** — `useItems`/`useLeaderboard` caricano tutto senza limite (ok ora, cresce linearmente). Aggiungere `.range()`/infinite query prima della scala.
- [ ] 🟡 **Ridurre il chunk principale** (585 KB) — Header/HeroSection/i18n/supabase sono eager; valutare ulteriore splitting.
- [ ] 🟡 **Rimuovere `lovable-tagger`** — dipendenza di dev residuo Lovable (solo dev, non spedita).
- [ ] 🟡 **`npm audit fix`** (senza `--force`) — pulisce le vuln **solo dev/build** (vitest, postcss, minimatch, ws, yaml); nessuna arriva in produzione → rischio reale basso.

---

## 7. Sicurezza — irrobustimenti (bassi/rimandati)

- [ ] 🟡 **Rate limiting** sulle edge function pubbliche/costose: `moderate-item` (abuso AI → costo Gemini / quota), `get-stripe-price` e `geocode-search` (chiamate upstream illimitate).
- [ ] 🟡 **Appeal spam** — l'INSERT su `moderation_appeals` non verifica che la decisione appartenga a chi fa ricorso → spam di appelli. Aggiungere il controllo di ownership.
- [ ] 🟡 **Storage `item-images`** — l'upload non è ristretto alla cartella dell'utente (solo abuso di storage, basso). Valutare policy folder-scoped come per `avatars`.
- [ ] 🟡 **send-push** — invia il `link` passato nella richiesta invece del `notif.link` verificato (resta comunque solo path interni).

---

## 8. Observability (Area N — non ancora auditata a fondo)

> **Area N auditata (2026-06-05):** aggiunto logging d'errore alle funzioni "soldi" mute (`create-checkout`/`create-portal-session`) + tolto il leak di `error.message`. Il resto richiede servizi esterni → sotto.
- [ ] 🟠 **Error tracking** — nessuno. `ErrorBoundary` fa solo `console.error`, nessuna dipendenza Sentry/telemetria. Valutare Sentry (richiede account) o una tabella `client_errors` leggera per gli errori frontend.
- [ ] 🟠 **Alerting fallimenti cron** — i fallimenti finiscono solo in `cron.job_run_details`, **nessuna notifica** (oggi 0 fallimenti su 427 run). Soluzione self-contained proposta: un pg_cron giornaliero che, se trova fallimenti nelle ultime 24h, invia una mail di alert all'admin via **Resend** (già configurato) — niente nuovi servizi esterni.
- [x] ✅ **Logging edge function** — coperte le funzioni critiche; le pubbliche di lettura (`get-stripe-price`/`geocode-search`) restano leggere (accettabile).
- [ ] 🟡 **Monitoraggio DLQ email** — code `auth_emails`/`transactional_emails` + `_dlq` esistono ma **vuote/dormienti** (email transazionali non cablate, vedi §4). Nulla da monitorare finché non si attivano.

---

## 9. Fix cosmetici (BUG-8) ✅ FATTO (2026-06-05)

- [x] ✅ `geocode-search` — User-Agent aggiornato a `RE-KEY/1.0 (+https://re-token.app)`.
- [x] ✅ `useItemClaim.ts` — gestione `premium_daily_limit_reached` unificata (il branch era oscurato dal match esatto → la rejection server/race veniva ingoiata in silenzio; ora toast+refresh per entrambi i percorsi).
- [x] ✅ Chiamate dirette a Nominatim dal browser (erano **5**, non 1) tutte instradate via `geocode-search` (aggiunta modalità **reverse** lato server). Nessun `nominatim.openstreetmap.org` rimasto in `src/`.

---

## 10. Aree audit ancora da fare

- [x] ✅ **Area L — i18n & accessibilità** (2026-06-05): chiavi allineate (312, 0 mancanti), persistenza lingua + `<html lang>`, `aria-label` switcher, rimosse 130 chiavi morte `call.*`, aggiunta `profile.someone_claimed`, data Leaderboard locale-aware. **Resta BUG-27** ↓.
- [ ] 🟡 **BUG-27 — Stringhe italiane hardcoded** (non passano da `t()`) — più ampio del previsto: oltre a `Premium.tsx` (quasi tutta) e alla riga abbonamento di `Profile.tsx`, anche **toast** (AppealDialog, PublishItem, Header, Index, AdminAppeals), **placeholder** (BetaGate, ItemsMap, UrbanAreaSearchDialog, AdminUsers, AdminAppeals) e **aria-label** (NotificationBell, Leaderboard, ItemDetail…). Gli utenti non italiani vedono un mix di lingue. Fix: ~35 chiavi × 5 lingue + instradare su `t()`/`LOCALE_TAG`. (`t()` senza interpolazione → concatenazione label+valore.)
- [x] ✅ **Area M — Data integrity & config** (2026-06-05): FK/cascade interni ok, indici hot-path ottimi, config allineata. **BUG-29 fixato** (la cancellazione account ora cancella davvero tutti i dati via `delete_user_data`). 
- [ ] 🟡 **Hardening FK→auth.users** (opzionale): aggiungere FK `ON DELETE CASCADE` verso `auth.users` su tutte le tabelle con `user_id`, così anche una cancellazione utente fatta dalla **dashboard Supabase** (che bypassa la edge function) pulisce da sola. I dati sono già senza orfani → i vincoli si aggiungono puliti.
- [ ] 🟠 **Area N — Observability**: vedi sezione 8.

---

## 11. Housekeeping

- [ ] 🟡 **File "fantasma" nella cartella padre** — `C:\Users\djlor\Desktop\Claude\{package.json, vite.config.ts, vitest.config.ts}` sono **fuori dal repo** e sembrano accidentali (causavano il fallimento dei test, ora aggirato con `root: __dirname`). Valutare di eliminarli.
- [ ] 🟡 **Revocare il Cloudflare API token** condiviso per aggiungere il DMARC, se non più necessario.
- [ ] 🟡 **Setup Stripe LIVE** (vedi sezione 2) — promemoria pre-go-live.
