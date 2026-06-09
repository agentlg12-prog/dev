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

> Architettura attuale: `capacitor.config.ts` usa `server.url = https://rekey.city` → l'app nativa è un **wrapper che carica il sito live**. Da valutare per il rischio rifiuto App Store (Apple 4.2 "minimum functionality").

- [ ] 🟠 🔒 **Push notifications — attivare Firebase (Android) + APNs (iOS)** (BUG-23) — oggi **non funzionano su device reali**. **Tutto il codice è già pronto**, manca solo creare il progetto Firebase e fornire 2 credenziali.

  **✅ Già fatto (lato progetto, 2026-06-05):** package allineato a `app.re_key.exchange` (Android+iOS), permesso `POST_NOTIFICATIONS`, plugin `@capacitor/push-notifications`, hook `usePushNotifications`, RPC `register_device_token` (BUG-24), funzione `send-push-notification` (FCM HTTP v1), trigger DB `notifica→push`, `build.gradle` applica il plugin Google se trova `google-services.json` (file **non** gitignorato → la CI lo usa in automatico).

  **👉 Da fare nella console Firebase (FCM = gratis):**
  1. **console.firebase.google.com** → Aggiungi progetto (es. "RE-KEY", Analytics opzionale).
  2. Aggiungi app → **Android** → **Nome pacchetto = `app.re_key.exchange`** (esatto) → SHA-1 si può saltare → **scarica `google-services.json`**.
  3. Metti `google-services.json` in `android/app/` (o passalo a Claude per committarlo). *(Non è segreto: finisce nell'APK.)* → la CI rebuilda l'APK con push attive.
  4. ⚙️ Impostazioni progetto → **Account di servizio** → **Genera nuova chiave privata** → JSON. ⚠️ **Segreto (chiave privata): NON committare.** Impostalo come secret Supabase:
     ```
     npx supabase secrets set FIREBASE_SERVICE_ACCOUNT_JSON="$(cat percorso/serviceAccountKey.json)"
     ```
  5. Avvisa Claude: committa `google-services.json` + (ri)deploia `send-push-notification` → push end-to-end su Android.

  **iOS (dopo, 🔒💸 richiede Apple Developer):** in Firebase → Cloud Messaging carica una **APNs auth key** (creata su Apple Developer), abilita la Push capability in Xcode + entitlement `aps-environment`. Lo stesso `send-push-notification` invia anche a iOS (instrada via FCM).
- [ ] 🟠 🔒 **Deep-link return per login nativo** (BUG-14) — su app nativa magic-link e Google OAuth **non completano la sessione**:
  - Magic link: il link email apre il **browser di sistema**, non l'app. Servono **Universal Links (iOS)** + **App Links (Android)**: hostare `public/.well-known/apple-app-site-association` e `assetlinks.json` su rekey.city + registrare i domini in Xcode/Manifest.
  - Aggiungere un listener `App.addListener('appUrlOpen', …)` che chiama `supabase.auth.exchangeCodeForSession(url)`.
  - Google OAuth: lanciarlo in **browser esterno** (`@capacitor/browser` / Custom Tabs / ASWebAuthenticationSession) — Google blocca l'OAuth dentro le WebView.
- [ ] 🟠 🔒 💸 **Firma di release** — le pipeline producono build **non firmate** (`assembleDebug` su Android, `CODE_SIGNING_ALLOWED=NO` su iOS). Per la pubblicazione servono keystore Android (AAB firmato) + certificati/provisioning iOS (richiede Apple Developer).
- [ ] 🟡 **Decisione architetturale** — valutare se restare "wrapper remoto" (`server.url`) o bundlare gli asset (`webDir`) per ridurre il rischio rifiuto store e abilitare l'offline.

---

## 4. Email & deliverability

- [ ] 🟠 **Cablare le email transazionali** — `enqueue_email` è infrastruttura **dormiente** (zero chiamanti; nel `payments-webhook` c'è un TODO). Oggi gli utenti ricevono solo notifiche in-app + la ricevuta Stripe. Da fare se si vogliono email di: conferma acquisto, nuova richiesta/claim, promemoria ritiro. (Inviare via Resend come fa `auth-email-hook`, oppure attivare il worker `process-email-queue` + relativo cron.)
- [ ] 🟡 **Irrigidire il DMARC** — oggi `p=none` (solo monitoraggio). Dopo qualche settimana di reputazione del dominio, passare a `p=quarantine` poi `p=reject`. Record: `_dmarc.rekey.city`.
- [ ] 🟡 **Reputazione dominio nuovo** — `rekey.city` e' nuovo; con Yahoo/alcuni provider la consegna puo' richiedere qualche giorno di "warm-up" (SPF+DKIM+DMARC gia' a posto).

---

## 5. Privacy & dati

- [x] ✅ **BUG-22a — coordinate esatte** (2026-06-05): risolto. `items.latitude/longitude` ora sono un punto **sfocato con offset random 300–500 m** (stabile, generato una volta); le coordinate esatte stanno in `item_locations` (solo service-role); l'owner legge le esatte via RPC per l'edit. Mappa e filtro distanza usano automaticamente le coordinate sfocate.
- [x] ✅ **BUG-22b — visibilità item per stato** (2026-06-05): risolto. La SELECT pubblica ora mostra solo `available`/`in_negotiation`; l'owner vede tutti i propri; il claimer vede l'item che ha richiesto; admin vede tutto. Verificato con test RLS (anon→solo `available`, claimer→`available,claimed`, owner→tutti).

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

- [x] ✅ `geocode-search` — User-Agent aggiornato a `RE-KEY/1.0 (+https://rekey.city)`.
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

- [ ] 🟡 **Ragione sociale / dati legali** — placeholder `[DA COMPLETARE]` presenti in Terms.tsx, Checkout.tsx (identità venditore) e Privacy.tsx. Da compilare con ragione sociale, indirizzo, email privacy prima del go-live.
- [ ] 🟡 **File "fantasma" nella cartella padre** — `C:\Users\djlor\Desktop\Claude\{package.json, vite.config.ts, vitest.config.ts}` sono **fuori dal repo** e sembrano accidentali (causavano il fallimento dei test, ora aggirato con `root: __dirname`). Valutare di eliminarli.
- [ ] 🟡 **Revocare il Cloudflare API token** condiviso per aggiungere il DMARC, se non più necessario.
- [ ] 🟡 **Setup Stripe LIVE** (vedi sezione 2) — promemoria pre-go-live.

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
- [ ] 🟠 🟡 **P1-10 — Motivazione moderazione (DSA art. 17) + Notice&Action (art. 16)** — **PARZIALE**. ✅ `moderate-item` produce `reason`+`category` e logga ogni decisione (`moderation_decisions`). ❌ Manca lo *statement of reasons* DSA completo (riferimento alla regola violata, indicazione "decisione automatizzata", mezzi di ricorso) consegnato all'utente, e un meccanismo per **segnalare contenuti illegali di terzi** (il "report" attuale in `ItemDetail.tsx` è solo per dispute di ritiro, non notice&action).
- [ ] 🟠 🟡 **P1-11 — Ricorsi allineati a DSA art. 20** — **PARZIALE**: esistono `Appeals`/`AdminAppeals`/`moderation_appeals`. Allineare: tempistiche dichiarate, garanzia di **revisione umana** (non solo automatizzata), esito motivato. (Collegato a TODO §7 "Appeal spam — ownership check".)
- [ ] 🟠 ❌ **P1-12 — Informativa moderazione IA + revisione umana** (GDPR art. 22; AI Act art. 50) — disclosure all'utente che la moderazione è gestita da IA + opzione esplicita di revisione umana. *Dove:* UI publish/moderation + informativa. (AI Act art. 50 applicabile dal **2 ago 2026**.)
- [ ] 🟠 ❌ **P1-13 — Policy di retention + job di cancellazione** (GDPR art. 5(1)(e)) — **assente**: i cron esistono solo per premi/email, nessuna pulizia dati. Definire tempi (messaggi, log moderazione/email, account inattivi) + pg_cron di cancellazione. *Dove:* migrazione DB + cron.
- [ ] 🟠 📄 **P1-14 — DPA fornitori + trasferimenti** (art. 28; capo V) — **contrattuale**. ✅ Geocoding già proxato server-side (`geocode-search`/Photon; nessuna chiamata diretta Nominatim dal browser). Restano: firmare DPA con Supabase/Stripe/Google, verificare hosting UE + SCC/DPF.
- [ ] 🟠 📄 **P1-15 — Registro dei trattamenti** (art. 30) — **da redigere** (la Parte 1 della review è la base).
- [ ] 🟠 🟡 **P1-16 — Premium: rinnovo + reminder + disdetta** (Dir. 2023/2673) — **PARZIALE**. ✅ `Premium.tsx` mostra prezzo, data di rinnovo/fine, "Disdici quando vuoi", disdetta via Stripe Customer Portal. ❌ Mancano: reminder pre-rinnovo, recap precontrattuale + link ai T&C, verifica che il portale soddisfi il "pulsante di disdetta" facilmente accessibile. (Vedi anche stringhe hardcoded BUG-27.)
- [ ] 🟠 📄 **P1-17 — Regolamento leaderboard + parere manifestazioni a premio** — redigere regolamento (criteri, periodo, premi, anti-abuso); far valutare a un legale la qualificazione IT (DPR 430/2001) e gli equivalenti DE/FR/ES; garantire una via di partecipazione **senza obbligo d'acquisto**.

### P2 — Medio termine (strutturali)

- [ ] 🟡 📄 **P2-18 — DPO/referente privacy + procedura data breach** (artt. 33-34) — governance.
- [ ] 🟡 ❌ **P2-19 — Localizzare i testi legali per paese** (incl. **Impressum** per la Germania) — dipende da P0-1/P0-2. *Dove:* i18n + pagine legali.
- [ ] 🟡 🟡 **P2-20 — Blindare la natura closed-loop delle Key** — tecnicamente ok (nessun trasferimento tra utenti, nessuna conversione in denaro; feature call/queue già rimosse). Esplicitare nei T&C: le Key non sono moneta, non rimborsabili in contanti, sorte del saldo alla chiusura account/servizio.
- [ ] 🟡 ✅ **P2-21 — Sicurezza** (art. 32) — base solida (RLS, lock policy, moderazione server-side, idempotenza Stripe). Restano i rate-limit e gli irrobustimenti già elencati in TODO §7/§8.
- [ ] 🟡 ❌ **P2-22 — Dashboard KPI di conformità** — vedi Parte 5 della review (% consensi registrati, tempi di evasione richieste interessati, % decisioni motivate, zero record orfani dopo delete, copertura DPA). *Dove:* `/admin`.
