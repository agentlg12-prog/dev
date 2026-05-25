# Leaderboard per Urban Area

Richiesta enorme. La spezzo in **3 fasi rilasciabili separatamente**. Confermami se va bene così o se vuoi tagliare/anticipare qualcosa. Ogni fase è autonoma e già utile.

---

## Fase 1 — Urban Area + nuovo sistema punti (MVP)

L'obiettivo minimo: classifiche locali vive e punti che premiano solo attività reali.

### Database

Nuove tabelle:
- `urban_areas` — `id`, `name` (es. "Ravenna Urban Area"), `country`, `lat`, `lng`, `is_autonomous boolean`, `parent_id` (per aggregazione futura).
- `urban_area_aliases` — mappa città/comune → `urban_area_id`. Popolata manualmente per le prime città IT, fallback "<Provincia> Urban Area".
- `user_profiles.urban_area_id` (nuova colonna, nullable).
- `point_events` — append-only: `user_id`, `kind` (`pickup_completed`, `claim_completed`, `mutual_confirm`, `first_exchange_bonus`, `penalty_no_response`, `penalty_report`), `points`, `claim_id`, `counterpart_id`, `month_key` (YYYY-MM), `created_at`. È la **fonte di verità** dei punti; `user_profiles.points` diventa cache.

### Assegnazione Urban Area

Quando l'utente imposta città/indirizzo (in profilo o pubblicando), una funzione `resolve_urban_area(city, country, lat, lng)` la mappa:
1. Se la città è in `urban_area_aliases` → usa quella.
2. Altrimenti, calcola Urban Area più vicina entro 40 km (formula haversine in SQL).
3. Altrimenti → "<Provincia/Country> Urban Area" creata al volo.

Una città diventa **autonoma** quando supera 50 utenti attivi negli ultimi 30 giorni (job mensile la promuove/declassa).

### Sistema punti (sostituisce gli attuali)

Tolgo i **+10 alla pubblicazione** (oggi è in `award_points_on_item_publish`). Nuovi eventi:
- ritiro completato (lato owner) → **+10**
- claim completato (lato claimer) → **+15**
- entrambi confermano → **+5 a entrambi**
- primo scambio con un nuovo counterpart → **+10 bonus** (controllato via `point_events`)
- claim cancellato per `owner_no_response` → **−10 owner**
- report accolto → **−20**

Tutti generati da trigger su `claims` (status → completed/cancelled) e ricalcolati su `user_profiles.points` tramite somma di `point_events`.

### Leaderboard

- Query attuale `useLeaderboard` ora accetta `urban_area_id` invece di `country`.
- Nuova RPC `get_monthly_leaderboard(p_urban_area_id, p_month_key)` somma `point_events` del mese.
- Reset mensile = naturale (cambia `month_key`); lo storico resta in `point_events`.
- Nuova tabella `monthly_winners` — `month_key`, `urban_area_id`, `rank`, `user_id`, `points`, `tokens_awarded`. Popolata da cron job il giorno 1 del mese, assegna token ai top 3.

### UI

- `Leaderboard.tsx`: chip "Urban Area" invece di paesi, mostra "posizione · punti del mese · −N dal podio".
- Sezione "Vincitori del mese scorso" che legge da `monthly_winners`.
- Profilo: mostra la propria Urban Area.

---

## Fase 2 — Badge e affidabilità visibile

- Tabella `user_badges` (`user_id`, `kind`, `awarded_at`, `month_key`).
- Job mensile assegna:
  - **Top Collector** → più claim completati nel mese nella propria Urban Area.
  - **Top Giver** → più ritiri completati nel mese.
  - **Reliable User** → ≥10 scambi totali e completion ratio ≥ 90% (riusa `get_user_reliability`).
- UI: badge sulla card utente, sul profilo pubblico e accanto al nome in classifica.

---

## Fase 3 — Anti-cheat

Misure progressive, tutte server-side nei trigger che inseriscono `point_events`:

1. **Cooldown coppia**: stessa coppia (`user_a`, `user_b`) può generare punti al massimo 1 volta ogni 7 giorni. Conteggio su `point_events.counterpart_id`.
2. **Tetto giornaliero**: max 3 scambi premiati/giorno per utente.
3. **Reputation score** (0..1) = funzione di completion ratio + età account + diversità counterpart. Moltiplica i punti guadagnati.
4. **Doppia conferma**: i +5 "mutual confirm" richiedono che *entrambi* abbiano cliccato "ritiro avvenuto" entro 24h dalla fine.
5. **Soft block multi-account**: indice su `(ip_hash, device_hash)` salvato al signup → se 2 account dallo stesso device fanno scambi tra loro, `point_events` viene marcato `suspicious=true` e non conta in classifica. Richiede salvare l'hash al login (lo aggiungo in `AuthContext`).
6. **Penalità reportabilità**: report accolto da admin → −20 punti + reputation −0.1.

---

## Scalabilità futura (predisposto, non implementato ora)

- `urban_areas.parent_id` permette di costruire **city leagues** (es. tutte le UA della Lombardia).
- `urban_areas.lat/lng` permette **cluster dinamici** per raggio (PostGIS in futuro).
- `point_events.month_key` + `urban_area_id` permette **sfide tra Urban Area** (somma punti UA vs UA in un periodo).
- Reputation score può evolvere in **ranking reputazionale** separato senza altre migrazioni.

---

## Cosa ti chiedo prima di partire

1. **Vado in ordine Fase 1 → 2 → 3** in messaggi separati? (consigliato — Fase 1 da sola è grossa)
2. **Punti retroattivi**: i punti già esistenti restano o li azzero/ricalcolo da `claims` storici?
3. **Lista iniziale Urban Area IT**: parto con le top ~20 città (Milano, Roma, Napoli, Torino, Palermo, Genova, Bologna, Firenze, Bari, Catania, Venezia, Verona, Padova, Trieste, Ravenna, Viterbo, Perugia, Ancona, Cagliari, Brescia) + fallback provincia per il resto, OK?
4. **Premio mensile top 3**: quanti token? Proposta: 1° = 20, 2° = 10, 3° = 5.

Dimmi le risposte e parto dalla Fase 1.
