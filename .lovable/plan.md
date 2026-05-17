# Antispam Q&A pubblica

Estensione del sistema di moderazione esistente alle domande pubbliche (`item_questions`). I controlli vengono fatti lato client prima dell'invio; ogni blocco viene registrato in `moderation_decisions` tramite la edge function `log-message-moderation` già in uso, così l'utente può fare appello con il flusso esistente.

> Nota: il rate limiting "vero" lato server non è supportato dalle nostre primitive backend. Lo implementiamo come controllo client-side basato sulla cronologia recente dell'utente letta da `item_questions` (timestamp + content). Resta aggirabile da un attaccante determinato, ma copre il 99% dei casi reali. Se vuoi un rate limit forte ti serve un'infrastruttura dedicata che oggi non abbiamo.

## Regole di spam

Nuovo file `src/lib/spamFilter.ts` con funzione `detectSpam(text, history)` che restituisce un `SpamKind | null`:

1. **`repeated_chars`** — sequenza dello stesso carattere ≥ 6 volte (es. `aaaaaa`, `!!!!!!`), oppure ≥ 80% del testo è la stessa lettera (escluso whitespace).
2. **`all_caps`** — testo ≥ 15 caratteri e ≥ 80% lettere maiuscole.
3. **`promo`** — pattern promozionali: parole come `sconto`, `offerta`, `gratis`, `promo`, `discount`, `free`, `coupon`, `vendita`, `compra`, `buy now`, `click here`, `visita`, multi-lingua (IT/EN/ES/FR/DE). URL e domini sono già coperti dal `contactFilter` esistente.
4. **`duplicate`** — il testo normalizzato (lowercase + trim + collapse spazi) coincide con una domanda dell'utente fatta nelle ultime 24 ore (su questo o altri item).
5. **`rate_limit`** — l'utente ha inviato ≥ 5 domande nell'ultimo minuto o ≥ 20 nell'ultima ora.

## Integrazione in `ItemDetail.tsx`

Nel submit della domanda pubblica (`handleAskQuestion`), prima della chiamata `askQuestion()`:

```text
1. detectContactInfo  → blocco "contact" (già esiste)
2. containsInappropriateContent → blocco "profanity" (già esiste)
3. detectSpam(text, recentHistory) → blocco "spam:<kind>" (NUOVO)
```

La `recentHistory` viene caricata via nuova query nel hook `useItemQuestions` (o direttamente in ItemDetail): tutte le domande dell'utente corrente nelle ultime 24h, ordinate per data. Cache di 1 min con React Query.

> Limite RLS: `item_questions` non ha `user_id` (le domande sono anonime). Per individuare quelle dell'utente serve aggiungere la colonna — vedi sezione Database.

## Log moderazione

Riuso della edge function `log-message-moderation` con `surface: "public_question"` e `filter_kind: "spam_<sotto-tipo>"`. L'utente vede il toast standard "Messaggio bloccato" con link alla pagina Appeals, identico al flusso contatti/insulti.

## Database

Migration necessaria per attribuire le domande all'autore (oggi sono anonime):

- `ALTER TABLE item_questions ADD COLUMN asker_id uuid` (nullable per retro-compat sui record esistenti).
- Default `auth.uid()` lato app (impostato all'insert).
- Policy INSERT aggiornata: `auth.uid() = asker_id`.
- Indice su `(asker_id, created_at DESC)` per le query di rate limit / duplicati.
- Le policy SELECT rimangono pubbliche (la Q&A resta visibile a tutti). Il display name non viene mostrato: l'`asker_id` serve solo per i controlli antispam.

## File toccati

- **NUOVO** `src/lib/spamFilter.ts` — regole `detectSpam` + test pattern multi-lingua
- `src/hooks/useItemQuestions.ts` — nuova query `useMyRecentQuestions()` (24h, utente corrente)
- `src/pages/ItemDetail.tsx` — chiamata a `detectSpam` nel submit + log
- `src/i18n/translations.ts` — 5 nuove chiavi (IT/EN/DE/ES/FR) per i messaggi di errore: `chat.spam_repeated`, `chat.spam_caps`, `chat.spam_promo`, `chat.spam_duplicate`, `chat.spam_rate`
- Migration DB per `asker_id`

## Cosa non viene fatto

- Niente rate limit server-side (limitazione infrastrutturale nota).
- Antispam non viene applicato alla chat privata 1-a-1 dei claim né alle risposte del proprietario (fuori scope per scelta tua).
