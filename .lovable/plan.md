## Obiettivo
Sostituire lo slider con tutte le Urban Area in Leaderboard con: UA di default = quella della geolocalizzazione del dispositivo (con fallback) + pulsante per cercarne un'altra.

## Comportamento UA di default
Risoluzione in cascata al primo caricamento della pagina:
1. Geolocalizzazione del dispositivo → reverse geocoding → match alias in `urban_areas` (riuso `resolve_urban_area` RPC).
2. Fallback: ultima UA salvata in `localStorage` (`leaderboard_last_urban_area`).
3. Fallback: `urban_area_id` del profilo utente (`user_profiles.urban_area_id`).
4. Fallback finale: "Tutte le Urban Area".

Ogni risoluzione riuscita viene memorizzata in `localStorage` per i prossimi accessi (così l'ultima geo nota persiste anche senza permesso GPS).

## UI nuova (sostituisce lo slider attuale)
Una riga compatta sopra la lista:

```text
[📍 Roma Urban Area ▾]    [🔍 Cambia]
```

- **Chip principale**: mostra il nome della UA attiva con icona MapPin. Tap = apre lo stesso dialog di ricerca.
- **Pulsante "Cambia"** (icona search + testo): apre un Dialog/CommandDialog con:
  - Input di ricerca con filtro live sul nome UA (case-insensitive).
  - Opzione fissa in cima: "📍 Usa la mia posizione" → forza nuova geolocalizzazione.
  - Opzione "🌍 Tutte le Urban Area".
  - Lista risultati raggruppata per country (ordine alfabetico), con check sull'attuale.
- Selezione → chiude dialog, aggiorna stato + localStorage, refetch leaderboard.

Componente shadcn: `Command` + `Dialog` (CommandDialog) — già disponibili.

## File da toccare (solo frontend)
- **`src/pages/Leaderboard.tsx`**: rimpiazza il blocco chip slider (righe 107–128) con chip+pulsante; aggiunge logica di risoluzione default + dialog.
- **Nuovo `src/components/UrbanAreaSearchDialog.tsx`**: CommandDialog riusabile (input + lista filtrabile + "usa posizione" + "tutte").
- **Nuovo `src/hooks/useDefaultUrbanArea.ts`**: hook che orchestra geo → localStorage → profilo → fallback, espone `{ urbanAreaId, source, refreshFromGeo() }`.

## Note tecniche
- Riuso `useUrbanAreas()` esistente per la lista.
- Per la geolocalizzazione riuso il pattern già presente in `src/pages/Index.tsx` (navigator.geolocation + reverse geocode Nominatim) → poi chiamo `resolve_urban_area` RPC con city/country.
- Nessuna modifica DB, nessuna modifica RPC, nessuna logica punti toccata.
- localStorage key: `retoken.leaderboard.urbanAreaId` (stringa UUID o `"all"`).
- Se la geo è negata silenziosamente al primo accesso, non mostro errori: passo direttamente ai fallback.
