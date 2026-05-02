## Obiettivo

Sostituire le chiamate WebRTC con **chiamate telefoniche reali mascherate** via Twilio. I numeri non vengono mai esposti tra gli utenti — la chiamata transita su un numero Twilio della piattaforma.

## Regola chiave (aggiornata)

Solo chi **pubblica un oggetto** deve avere un numero verificato. La verifica via OTP viene richiesta automaticamente al momento della pubblicazione del **primo oggetto** dell'utente. Chi vuole solo richiedere oggetti non deve registrare alcun numero.

Conseguenza sul flusso chiamata:
- Il **proprietario** dell'oggetto ha sempre un numero verificato (vincolo di pubblicazione).
- Il **richiedente** (claimer) può chiamare il proprietario senza avere un numero proprio: Twilio chiama il proprietario direttamente, e il claimer parla *attraverso l'app* (audio WebRTC dal browser → SIP/Twilio Voice JS SDK → PSTN verso il proprietario). In questo modo:
  - Il proprietario riceve una chiamata reale sul suo telefono, vedendo solo il numero Twilio della piattaforma.
  - Il claimer non espone alcun numero (non ne ha nemmeno uno).
  - Il proprietario non può scoprire chi lo chiama.

## Flusso utente

### Pubblicazione (one-time)
1. L'utente compila l'oggetto e preme "Pubblica".
2. Se è il suo primo oggetto e non ha numero verificato → dialog OTP:
   - Inserisce numero in formato internazionale.
   - Riceve SMS con codice 6 cifre (Twilio Verify o SMS custom).
   - Conferma → numero salvato come verificato → pubblicazione completata.
3. Pubblicazioni successive non richiedono nuova verifica.

### Chiamata (claimer → owner)
1. Claimer apre la chat dell'oggetto e preme "Chiama".
2. Il browser apre un mini-dialog "Chiamata in corso…" e si connette via **Twilio Voice JavaScript SDK** (token generato server-side).
3. Twilio compone il numero del proprietario presentando il numero Twilio come CallerID.
4. Quando il proprietario risponde, l'audio è bidirezionale tra browser claimer ⇄ telefono owner.
5. O termina con il pulsante "Termina" nel browser, oppure il proprietario riaggancia.

## Modifiche tecniche

### Database (migration)
- `user_phone_numbers`: `user_id` (PK), `phone_e164`, `verified_at`, `created_at`. RLS: solo proprietario legge/modifica.
- `phone_verifications`: `user_id`, `phone_e164`, `code_hash`, `expires_at`, `attempts`. Solo service role.
- `call_sessions`: `id`, `claim_id`, `caller_id` (claimer), `callee_id` (owner), `twilio_call_sid`, `status` (`initiated`/`ringing`/`in_progress`/`completed`/`failed`/`no_answer`), `started_at`, `ended_at`, `duration_seconds`. RLS: solo i due partecipanti SELECT; INSERT/UPDATE solo service role.
- Drop tabella `call_signals` (legacy WebRTC peer-to-peer).
- `call_blocks` resta com'è.

### Connettore Twilio
- Attivare il connettore Twilio.
- L'utente deve fornire/acquistare:
  - Account SID + Auth Token (o API Key/Secret).
  - Un numero Twilio con capacità **Voice + SMS** nel paese di riferimento.
  - Una **TwiML App SID** (per il SDK browser).
- Abilitare SMS Pumping Protection e restringere SMS Geo Permissions.

### Edge functions
- `phone-verify-start` — input: numero E.164. Genera OTP 6 cifre, salva hash + scadenza 10 min, invia SMS via Twilio. Rate-limit 3/ora per utente.
- `phone-verify-confirm` — input: codice. Verifica (max 5 tentativi), salva in `user_phone_numbers`.
- `voice-token` — restituisce un **Twilio Access Token** (capability: Voice outbound) JWT short-lived per il browser del claimer. Identifica il claim e il claimer.
- `voice-twiml` — endpoint pubblico (no JWT). Riceve la chiamata in arrivo dal SDK con `claim_id`. Server-side risolve il numero del proprietario, crea `call_sessions`, restituisce TwiML `<Response><Dial callerId="+TWILIO"><Number>+OWNER</Number></Dial></Response>`. Il numero del proprietario non passa mai dal client.
- `voice-status-webhook` — Twilio `StatusCallback`: aggiorna `call_sessions` (ringing/answered/completed/failed) e pubblica eventi Realtime.
- `voice-hangup` — il claimer lo chiama per terminare anticipatamente; aggiorna Twilio Call SID e `call_sessions`.

### Frontend

**Pubblicazione (PublishItem.tsx)**
- Prima del submit finale, controlla `user_phone_numbers` per l'utente.
- Se assente → apre `<PhoneVerificationDialog>` con due step: numero → OTP. Solo dopo conferma OTP procede al `createItem`.
- Se l'utente annulla, la pubblicazione viene bloccata con messaggio chiaro.

**Componente nuovo `PhoneVerificationDialog`**
- Step 1: input numero (con prefisso paese, validazione E.164 con `libphonenumber-js`).
- Step 2: input OTP 6 cifre con timer di scadenza e pulsante "Reinvia".
- Errori chiari (codice errato, scaduto, numero invalido).

**Profilo**
- Sezione "Numero di telefono" che mostra numero verificato (mascherato es. `+39 ••• ••• 1234`) con pulsante "Cambia numero" che riapre `PhoneVerificationDialog`.

**Chiamata (ItemDetail.tsx + nuovo CallContext)**
- Sostituire l'attuale `CallContext` WebRTC con uno snello basato su Twilio Voice SDK (`@twilio/voice-sdk`).
- Pulsante chiama disponibile solo per il claimer (non per il proprietario, che riceve chiamata reale sul telefono).
- Flusso: richiede `voice-token` → `new Device(token)` → `device.connect({ params: { claim_id } })`.
- UI: stato ("Chiamata in corso…", "In conversazione", durata), pulsante mute (gestito client-side sul microfono del browser), pulsante termina.
- **Rimossi**: dialog WebRTC peer-to-peer, listener globale `call_signals`, gestione ICE/offer/answer.

### Privacy & sicurezza
- Numero proprietario mai inviato al client; solo TwiML server-side lo conosce.
- OTP: hash sha256 con salt, scadenza 10 min, max 5 tentativi.
- Rate-limit `voice-token` server-side: max 3 chiamate/10 min per coppia (claimer, claim).
- `call_sessions` accessibile via RLS solo a `caller_id`/`callee_id`.
- Nessun log di numeri completi nei log delle edge function (mascherati `+39••••1234`).
- Aggiornare `@security-memory` con i nuovi flussi (telefonia, OTP, Twilio).

### Costi (informativi per l'utente)
- Numero Twilio: ~1 €/mese.
- SMS verifica: ~0,05 €/SMS.
- Voice: ~0,01–0,02 €/min lato chiamato + ~0,004 €/min lato browser.

## Cosa serve dall'utente prima dell'implementazione

1. Conferma di procedere con **Twilio**.
2. Connessione al connettore Twilio (Account SID, Auth Token o API Key/Secret).
3. Indicazione del **numero Twilio** acquistato (Voice + SMS) e del **TwiML App SID**.

Una volta confermato e collegato, procediamo con migration + edge functions + UI.

## Diagramma flusso

```text
PUBBLICAZIONE
  Pubblica oggetto ──► numero verificato? ── sì ──► crea item
                                  │ no
                                  ▼
                          dialog OTP (SMS Twilio)
                                  │ confermato
                                  ▼
                              crea item

CHIAMATA
  Claimer "Chiama" ──► voice-token (edge fn)
       │
       ▼
  Twilio Device.connect({claim_id})
       │
       ▼  (Twilio richiede TwiML)
  voice-twiml ──► risolve owner phone server-side
       │
       ▼
  Twilio chiama owner.phone con CallerID = +TWILIO
       │
       ▼
  Owner risponde ──► audio bridge browser ⇄ PSTN
       │
       ▼
  voice-status-webhook aggiorna call_sessions in realtime
```
