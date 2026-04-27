
# Rating affidabilità basato sul comportamento

## Obiettivo

Sostituire il rating attuale (calcolato in modo grezzo) con **due metriche distinte**, entrambe visibili sul profilo pubblico:

- **Affidabilità come publisher**: quando qualcuno reclama un mio oggetto, lo consegno davvero?
- **Affidabilità come claimer**: quando spendo un token per un oggetto, vado davvero a ritirarlo?

## Come si misura

Per ogni `claim` che esce dallo stato `pending` consideriamo solo gli esiti "reali" (esclusi i `queued` cancellati per coda):

```text
Publisher score = completed / (completed + cancelled_by_owner + expired_by_owner)
Claimer  score  = completed / (completed + cancelled_by_claimer + expired_by_claimer)
```

- `completed` = ritiro andato a buon fine (già tracciato).
- `cancelled_by_owner` = il proprietario ha ritirato l'oggetto / rifiutato dopo l'accettazione.
- `cancelled_by_claimer` = il claimer ha rinunciato al ritiro dopo aver speso il token.
- `expired_by_*` = scadenza dei 3 giorni senza ritiro (responsabilità imputata in base a chi non ha risposto in chat — fase 2, opzionale).

Mappiamo il rapporto 0..1 in stelle 2..5 (un nuovo utente non parte da zero) e mostriamo il numero di interazioni reali come "campione".

Utenti senza storico: badge "Nuovo utente" senza stelle, invece di un valore neutro fittizio.

## Cosa serve a livello di dati

Il database oggi non distingue chi ha annullato un claim. Serve una piccola modifica:

- aggiungere su `claims` due campi:
  - `cancelled_by` (uuid, nullable) — l'utente che ha eseguito la cancellazione
  - `cancellation_reason` (text, nullable) — `'owner_withdraw'`, `'claimer_giveup'`, `'expired'`, `'queue_clear'`
- aggiornare la funzione `cancel_claim` per scrivere questi campi quando cancella
- aggiornare `confirm_pickup` (nessun cambio: resta `completed`)
- aggiornare `promote_next_claim` per marcare le cancellazioni di coda come `'queue_clear'` (vanno escluse dai rating)

Backfill: per i claim storici già `cancelled` impostiamo `cancellation_reason = 'unknown'` così non sporcano le metriche.

## Modifiche al codice

### Hook
`src/hooks/usePublicProfile.ts` → sostituire `useUserReliability` con `useUserReliabilityStats(userId)` che restituisce:

```ts
{
  asPublisher: { completed, failed, rating, sampleSize, isNew },
  asClaimer:   { completed, failed, rating, sampleSize, isNew },
  publishedCount: number,
}
```

Le query:
- `asPublisher`: claims su `items.user_id = userId`, raggruppati per esito (esclusi `queue_clear` e gli `unknown` storici).
- `asClaimer`: claims con `claimer_id = userId`, stessa logica.

### UI profilo pubblico
`src/pages/PublicProfile.tsx` → due card affiancate:

```text
┌─────────────────────────────┐  ┌─────────────────────────────┐
│ Come pubblicatore           │  │ Come ritiratore             │
│ ★★★★☆ 4.6                   │  │ ★★★☆☆ 3.2                   │
│ 12 ritiri · 1 annullato     │  │ 5 ritiri · 2 annullati      │
└─────────────────────────────┘  └─────────────────────────────┘
```

Se `isNew` → badge "Nuovo utente" + tooltip "Non abbastanza interazioni per un punteggio".

### i18n
Nuove chiavi (5 lingue):
`public_profile.as_publisher`, `public_profile.as_claimer`, `public_profile.completed_pickups`, `public_profile.failed_pickups`, `public_profile.new_user`, `public_profile.new_user_desc`.

## Dettagli tecnici

- Migration SQL: `ALTER TABLE claims ADD COLUMN cancelled_by uuid, ADD COLUMN cancellation_reason text;` + indice su `(claimer_id, status)` e `(item_id, status)` per le query di rating.
- Aggiornamento delle funzioni `cancel_claim` e `promote_next_claim` (stessa firma, comportamento esteso).
- `useUserReliabilityStats` esegue 2 query parallele filtrate per `cancellation_reason IN ('owner_withdraw','claimer_giveup','expired') OR status = 'completed'`.
- Nessuna nuova tabella, RLS esistenti già consentono la lettura aggregata (claims sono leggibili da owner e claimer; per il profilo pubblico useremo una funzione `SECURITY DEFINER` `get_user_reliability(p_user_id)` che restituisce solo i contatori aggregati, senza esporre i singoli claim).

## File toccati

- `supabase/migrations/<new>.sql` (nuovo)
- `src/hooks/usePublicProfile.ts` (refactor `useUserReliability`)
- `src/pages/PublicProfile.tsx` (due card invece di una)
- `src/i18n/translations.ts` (nuove chiavi × 5 lingue)
