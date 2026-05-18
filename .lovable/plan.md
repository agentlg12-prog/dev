## Pannello Admin / Moderazione

Creiamo una sezione `/admin` accessibile solo agli utenti con ruolo `admin` (gestito tramite la tabella `user_roles` già esistente, con la funzione `has_role`). L'attuale pagina `/admin/appeals` resta come sotto-sezione.

### Struttura

Nuovo layout con sidebar (`/admin/*`):

```
/admin                  → Dashboard (KPI + grafici)
/admin/appeals          → (già esistente) Appelli moderazione
/admin/moderation       → Decisioni di moderazione (items + messaggi)
/admin/users            → Lista utenti + dettagli + azioni
```

### 1. Dashboard `/admin`

KPI cards con conteggi live:
- Utenti totali, nuovi (7g / 30g)
- Oggetti pubblicati (totali, available, claimed, withdrawn, pickup_failed)
- Claim attivi (pending / queued / completed / cancelled)
- Appelli in attesa
- Decisioni di moderazione respinte negli ultimi 7g (items + messaggi)
- Top categorie di spam/blocco messaggi (`filter_kind`)

Grafici semplici (Recharts già nel progetto):
- Iscrizioni utenti per giorno (ultimi 30g)
- Pubblicazioni oggetti per giorno
- Messaggi bloccati per `filter_kind` (bar chart)

### 2. `/admin/moderation`

Tab unificato per:
- **Items bloccati** — query su `moderation_decisions` dove `allowed = false`, con filtro per categoria/data e link all'utente
- **Messaggi bloccati** — query su `message_moderation_decisions` con filtro per `surface` (`public_question`, ecc.) e `filter_kind` (`spam`, `contact`, `inappropriate`)

Per ogni riga: snippet, utente, data, categoria, pulsante "Apri appello collegato" se presente.

### 3. `/admin/users`

Lista paginata utenti (`user_profiles` + join opzionale con conteggi):
- Avatar, display_name, country, points, data iscrizione
- Conteggio oggetti pubblicati, claim completati/falliti, blocchi moderazione subiti (count su `moderation_decisions` e `message_moderation_decisions`)
- Badge ruolo (admin / user)
- Filtro ricerca per nome
- Riga espandibile con dettagli + azioni admin:
  - Promuovi/rimuovi ruolo `admin` (insert/delete in `user_roles`)
  - Link al profilo pubblico

Le statistiche aggregate per utente vengono calcolate via una nuova RPC `get_admin_user_stats(p_limit, p_offset, p_search)` per evitare N+1.

### 4. Sicurezza & accesso

- Tutte le route `/admin/*` sono protette lato client (redirect a `/` se non admin) **e** lato dati: le query usano RLS. Aggiungiamo policy `SELECT` "admin can view all" dove serve:
  - `user_profiles` → già pubblico in lettura ✓
  - `items`, `claims`, `notifications` → aggiungiamo policy admin-read-all
  - `moderation_decisions`, `message_moderation_decisions` → già accessibili a service role; aggiungiamo policy admin SELECT
- Nuova RPC `get_admin_user_stats` con `SECURITY DEFINER` che fa `has_role(auth.uid(), 'admin')` come prima cosa, altrimenti `raise exception`.
- Nuova RPC `get_admin_dashboard_kpis()` stessa logica.
- Nuova RPC `set_user_role(p_user_id, p_role, p_grant boolean)` admin-only.

### 5. Navigazione

- Voce "Admin" nell'header e nel dropdown profilo, visibile **solo** se `has_role(user.id, 'admin')` (nuovo hook `useIsAdmin`).
- Sidebar interna `/admin` con shadcn `Sidebar` (Dashboard, Moderazione, Appelli, Utenti).

### File toccati

**Nuovi**
- `src/pages/admin/AdminLayout.tsx` (sidebar + outlet)
- `src/pages/admin/AdminDashboard.tsx`
- `src/pages/admin/AdminModeration.tsx`
- `src/pages/admin/AdminUsers.tsx`
- `src/hooks/useIsAdmin.ts`
- `src/hooks/useAdminStats.ts` (React Query wrappers per le RPC)
- Migration SQL: nuove RPC + policy admin

**Modificati**
- `src/App.tsx` — nuove route sotto `/admin` con layout annidato; sposta `/admin/appeals` dentro layout
- `src/components/Header.tsx` — link "Admin" condizionale
- `src/pages/AdminAppeals.tsx` — adattata al nuovo layout (rimuove `<Header>` interno)
- `src/i18n/translations.ts` — chiavi admin (IT/EN/DE/ES/FR)

### Non incluso
- Niente azioni distruttive irreversibili sugli utenti (ban/cancellazione) in questa iterazione — solo gestione ruoli e visualizzazione. Possiamo aggiungerle dopo se serve.
- Niente export CSV (aggiungibile in seguito).

Confermi e procedo, oppure vuoi modifiche (es. includere ban utenti, export, altre statistiche)?
