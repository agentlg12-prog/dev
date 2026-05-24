# Hardening della classifica

Ho verificato `useLeaderboard`, `Leaderboard.tsx` e `CityLeaderboardStrip.tsx`. Funziona, ma ho trovato 5 casi in cui può rompersi o mostrare informazioni sbagliate.

## Problemi trovati

1. **Errore di rete silenzioso** — se la query fallisce, l'utente vede "Nessun risultato" identico al caso di classifica vuota. Nessun retry possibile senza ricaricare.
2. **`CityLeaderboardStrip` nasconde gli errori** — su errore restituisce `null`, la sezione sparisce dalla home senza spiegazione.
3. **Posizione personale errata se sei fuori dai primi 50** — `myRank` viene calcolato con `findIndex` sulle sole 50 righe caricate. Se sei 67°, mostra rank 0 (cioè nascosto). L'utente pensa di non avere posizione.
4. **Utenti bannati ancora in classifica** — la query filtra solo `points > 0`, non esclude `banned_at IS NOT NULL`. Un utente bannato che aveva accumulato punti continua ad apparire.
5. **Parità di punti non deterministica** — due utenti con stessi punti possono scambiarsi di posto ad ogni refresh. Serve un secondo criterio (`created_at ASC` = chi è arrivato prima vince il pareggio).

Inoltre la "My rank card" mostra `0` punti se il profilo non ne ha ancora: meglio uno stato vuoto motivante ("guadagna i tuoi primi punti pubblicando un oggetto").

## Cosa cambio

**`src/hooks/useLeaderboard.ts`**
- Aggiungere ordinamento secondario per `created_at ASC` (tie-breaker stabile).
- Escludere utenti bannati con `.is("banned_at", null)`.
- Esporre `error` e `isError` (già disponibili da react-query, basta usarli).
- Nuova query `useMyLeaderboardRank(country)` che usa una RPC o un conteggio per ottenere la mia posizione globale anche se sono fuori dai primi 50.

**Migrazione DB (read-only function)**
Aggiungere `public.get_user_leaderboard_rank(p_user_id uuid, p_country text)` che ritorna la mia posizione contando quanti utenti non-bannati con `points > 0` hanno punti maggiori dei miei (+1). Sicura come SECURITY DEFINER, leggibile da tutti.

**`src/pages/Leaderboard.tsx`**
- Stato di errore con messaggio + bottone "Riprova" che chiama `refetch()`.
- Se l'utente ha punti ma è fuori dai primi 50, mostrare la card "La tua posizione" sotto la lista con il rank reale (es. `#67`).
- Se `myProfile.points === 0`, sostituire il valore "0" con un piccolo invito: "Pubblica il tuo primo oggetto per entrare in classifica".

**`src/components/CityLeaderboardStrip.tsx`**
- Su errore, non sparire: mostrare riga compatta con "Classifica non disponibile" + retry.

## Dettagli tecnici

```text
useLeaderboard:
  .gt("points", 0)
  .is("banned_at", null)        ← nuovo
  .order("points", desc)
  .order("created_at", asc)     ← nuovo tie-breaker
  .limit(50)
```

```sql
-- nuova funzione
create or replace function public.get_user_leaderboard_rank(
  p_user_id uuid,
  p_country text default null
) returns integer
language sql stable security definer set search_path = public as $$
  with me as (
    select points, country from user_profiles
    where user_id = p_user_id and banned_at is null and points > 0
  )
  select case when (select points from me) is null then null
    else 1 + (
      select count(*) from user_profiles up, me
      where up.banned_at is null
        and up.points > 0
        and (p_country is null or p_country = 'all' or up.country = p_country)
        and (up.points > me.points
             or (up.points = me.points and up.created_at < (
                  select created_at from user_profiles where user_id = p_user_id)))
    )
  end;
$$;
```

Nessuna modifica a business logic, solo robustezza e UX dei casi limite.