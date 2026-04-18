
## Sistema punteggio per città/nazione

### Stato attuale
- `user_profiles` ha già `points`, `city`, `display_name`
- Punti assegnati: **+1** in `claim_item` (al proprietario quando qualcuno prenota)
- Nessun punto su pubblicazione oggetto
- Nessun punto su ritiro completato (`confirm_pickup`)
- Classifica filtra solo per città, non per nazione
- Manca campo `country` nei profili

### Cambiamenti richiesti

**1. Schema DB** (migration)
- Aggiungere colonna `country` (text) a `user_profiles`
- Modificare funzione `claim_item`: rimuovere `+1 punto` al proprietario (sostituito da +10 alla pubblicazione)
- Modificare funzione `confirm_pickup`: assegnare **+100 punti** al proprietario dell'oggetto quando il ritiro viene confermato
- Modificare funzione `cancel_claim`: rimuovere il `-1 punto` (non più necessario, dato che non si assegnano più punti alla prenotazione)
- Creare trigger su `items` INSERT: assegnare **+10 punti** all'utente che pubblica (upsert su `user_profiles`)

**2. Frontend**
- `useLeaderboard`: aggiungere supporto filtro per `country` (oltre a city)
- `Leaderboard.tsx`:
  - Form setup profilo: aggiungere campo "Nazione" (oltre a città/nome)
  - Aggiungere selettore vista: "Mia città" / "Nazione"
  - Mostrare il punteggio personale (già presente nella card "my rank")
  - Mostrare badge informativo: "+10 per ogni oggetto pubblicato · +100 per ogni ritiro completato"
- `useLeaderboard` query: filtra per country quando in modalità nazionale
- Nuovo hook/query `useAvailableCountries` analogo a `useAvailableCities`

**3. Traduzioni** (`translations.ts`)
- Nuove chiavi: `leaderboard.country_placeholder`, `leaderboard.all_countries`, `leaderboard.view_city`, `leaderboard.view_country`, `leaderboard.points_info`, etc.

**4. Profilo esistenti**
- Gli utenti già registrati dovranno aggiungere la nazione (il form `needsSetup` controllerà anche `!country`)

### File da modificare
- Migration SQL (nuova)
- `src/hooks/useLeaderboard.ts`
- `src/pages/Leaderboard.tsx`
- `src/i18n/translations.ts`
- `src/components/CityLeaderboardStrip.tsx` (rinominare o aggiornare etichette)

### Nota
La classifica principale richiesta è **per nazione**; la vista per città resta come filtro secondario (utile e già implementato).
