# ReKey — Audit di sistema + Riprogettazione Urban Clustering & Leaderboard

> Documento di architettura. Copre: (1) audit del sistema attuale, (2) nuovo Urban Clustering,
> (3) nuova Leaderboard economico-sociale, (4) integrazione tra i due, (5) rischi e trade-off.
> Riferimenti di codice in formato `file:riga`.

---

## 0. Modello mentale del sistema

ReKey è un marketplace di oggetti gratuiti con tre economie intrecciate:

1. **Economia delle Chiavi** (valuta hard, acquistata in € — `TokenShop.tsx`): si spende **1 chiave per sbloccare**
   un oggetto (`claim_item`), rimborsata se lo scambio non si conclude.
2. **Economia dei Punti** (reputazione soft, mensile — `point_events`): generata completando scambi,
   alimenta la classifica.
3. **Geografia** (`urban_areas`): dovrebbe partizionare la competizione in aree locali.

Il vincolo di design richiesto è che queste tre economie siano **un sistema unico**: i punti nascono
dagli scambi, gli scambi bruciano chiavi, e i premi della classifica restituiscono chiavi — ma **meno**
di quante ne vengano bruciate (sistema deflazionario).

---

## 1. AUDIT DEL SISTEMA ESISTENTE

### 1.1 Flusso oggetti / chiavi (così com'è)

| Fase | Funzione | Effetto chiavi | Effetto stato |
|------|----------|---------------|---------------|
| Sblocco | `claim_item` (`20260528182042`) | −1 chiave (non-premium); premium = gratis, max 1/giorno | item → `in_negotiation`, claim `pending` (72h) |
| In coda | `claim_item` (solo premium) | 0 | claim `queued` |
| Annulla | `cancel_claim` (`20260515173047`) | +1 rimborso (non-premium) | promuove la coda o item → `available` |
| Scaduto | `expire_pending_claims` (cron 5 min) | +1 rimborso | item → `pickup_failed`, reason `owner_no_response` |
| Completato | `confirm_pickup` (`20260427205927`) | chiave **bruciata** (nessun rimborso) | item → `claimed` |
| Promozione coda | `promote_next_claim` | −1 al prossimo (non-premium) | prossimo → `pending` |

**Osservazione economica chiave:** l'unico **sink reale** di chiavi è il *completamento* dello scambio
(`confirm_pickup`). Ogni annullamento o scadenza rimborsa. Quindi:

```
chiavi bruciate nel mese ≈ numero di pickup completati da claimer non-premium
```

I premium non bruciano chiavi (abbonamento € + 1 sblocco/giorno gratis).

### 1.2 Scoring attuale della leaderboard (`20260525142608`)

- Trigger `handle_claim_points` su `claims` UPDATE → su `completed`:
  - proprietario **+10** (`pickup_completed`)
  - claimer **+15** (`claim_completed`)
  - primo scambio tra i due: **+10** a entrambi (`first_exchange_bonus`)
  - `owner_no_response`: proprietario **−10**
- Anti-farming in `award_points`: **max 3 eventi positivi/giorno**, **cooldown 7 giorni** per coppia.
- Classifica = `get_monthly_leaderboard`: somma `point_events` del mese (esclusi `suspicious`),
  esclude bannati, filtra per `urban_area_id`, ordina per punti DESC, tie-break `created_at ASC`.
- Premi: `finalize_monthly_winners` → top 3 per area = **20/10/5 chiavi**.
- Autonomia area: `recompute_urban_area_autonomy` → `is_autonomous = (utenti_attivi_30g ≥ 50)`.

### 1.3 INCOERENZE E BUG CRITICI TROVATI

> Questi non sono rischi teorici: sono difetti presenti nel codice attuale.

**🔴 BUG-1 — La leaderboard per-area è completamente morta.**
La colonna `user_profiles.urban_area_id` **non viene mai scritta da nessuna parte** del codice
(verificato su `src/` e `supabase/migrations/`). `resolve_urban_area` esiste, ma il risultato è usato
solo lato client in `useDefaultUrbanArea.ts` per *visualizzare* un'area — non viene mai salvato sul profilo.
Conseguenze:
- ogni utente ha `urban_area_id = NULL`;
- `get_monthly_leaderboard(area_id)` con un'area specifica restituisce **sempre vuoto**;
- `finalize_monthly_winners` itera le aree e chiama `get_monthly_leaderboard(ua.id,…)` → **nessun vincitore
  viene mai premiato**. L'intero sistema di reward è inerte.
- Funziona di fatto solo la classifica **globale** (`p_urban_area_id = NULL`).

**🔴 BUG-2 — Le funzioni mensili non sono schedulate.**
`finalize_monthly_winners` e `recompute_urban_area_autonomy` non sono agganciate a nessun `cron.schedule`
(a differenza di `expire_pending_claims` e `send_pickup_reminders`). Anche risolto BUG-1, i premi non
partirebbero mai automaticamente.

**🔴 BUG-3 — `recompute_urban_area_autonomy` è un no-op.**
Aggiorna solo righe con `parent_id IS NOT NULL` (`20260525142608:366`), ma nessuna area figlia viene
mai creata. La gerarchia `parent_id` è morta. La soglia dei 50 utenti non scatta mai.

**🟠 INC-1 — Doppio binario di punteggio incoerente.**
`confirm_pickup` (`20260427205927:124`) somma ancora **+100** direttamente a `user_profiles.points`,
mentre il nuovo sistema scrive su `point_events`. `user_profiles.points` diventa un misto di +100 legacy
e incrementi `award_points`, scollegato dalla classifica mensile (che legge `point_events`). Eppure
`PublicProfile.tsx` e `CityLeaderboardStrip.tsx` mostrano `user_profiles.points` → il numero mostrato in
profilo **non corrisponde** al punteggio della classifica.

**🟠 INC-2 — Tie-break punitivo per i nuovi.**
Parità di punti → vince `created_at` più vecchio (`20260525142608:264,300`). Un nuovo utente con gli stessi
punti di un veterano è **strutturalmente sotto**, per sempre. Contraddice il requisito "bilanciare nuovi e storici".

**🟠 INC-3 — Copertura geografica nulla fuori dai 20 seed.**
`resolve_urban_area` fa match per alias (20 città IT) o area autonoma più vicina **entro 40 km**. Un utente a
Madrid, o in un paese a 50 km da Milano, ottiene `NULL`. Il sistema non è globale né scalabile com'è.

### 1.4 EXPLOIT E LOOP ECONOMICI

**EXP-1 — Area-shopping (manipolazione classifica).** Il selettore area è lato client e libero
(`useDefaultUrbanArea` accetta `manual`, geo spoofabile). Se in futuro si lega il rank all'area scelta dal
client invece che a un'area verificata server-side, un utente potrebbe scegliere l'area meno competitiva.
*(Oggi mascherato da BUG-1, ma è una mina al momento del fix.)*

**EXP-2 — Collusion farming.** Due o più account che completano scambi "veri" si scambiano punti.
Il cooldown 7 giorni limita una singola coppia a ~4 scambi/mese, ma con **N partner** si raggiunge il tetto
di 3 eventi/giorno = **~90 eventi/mese** del tutto leciti. Nessun costo se gli account sono premium
(sblocco gratuito). Lo scoring premia il **volume**, non il valore.

**EXP-3 — La reputazione esiste ma non conta.** `get_user_reliability` (`20260427205927:184`) calcola già
completati/falliti per publisher e claimer, ma **non entra nello scoring**. L'affidabilità non è premiata.

**EXP-4 — Inflazione potenziale dei reward.** Lo schema 20/10/5 chiavi per area è **fisso** e scollegato dal
volume reale: un'area con 3 scambi completati totali emetterebbe comunque 35 chiavi a fronte di ~3 chiavi
bruciati → fortemente **inflazionario**. Va invertito (vincolo richiesto dall'utente).

---

## 2. NUOVA ARCHITETTURA — URBAN CLUSTERING

### 2.1 Obiettivi

- Copertura **globale** (niente seed list statica).
- Cluster **emergenti** da prossimità + densità utenti + intensità di interazione.
- Capacità di **espandersi, frammentarsi, fondersi** in base all'attività reale.
- Semplice da calcolare e scalabile (job periodico, non realtime).

### 2.2 Primitiva geografica: celle invece di città

Introdurre uno strato atomico di **zone** basato su una griglia geospaziale gerarchica
(**H3** raccomandato; in alternativa geohash). Ogni evento (utente, item, scambio) è taggato alla cella che
contiene la sua lat/lng. La cella è l'unità indivisibile; le Urban Area sono **insiemi di celle contigue**.

```
zones (
  h3_index    text primary key,   -- es. risoluzione 6 (~36 km², edge ~3 km)
  centroid_lat double precision,
  centroid_lng double precision,
  urban_area_id uuid null references urban_areas(id),  -- a quale cluster appartiene ora
  -- contatori attività rolling 30g, aggiornati incrementalmente
  active_users int default 0,
  completed_exchanges_30d int default 0,
  interaction_score_30d numeric default 0
)
```

`urban_areas` resta la tabella dei cluster, ma diventa **derivata** (popolata dal job), non più una seed list
hardcoded. Aggiungo:

```
alter table urban_areas
  add column status text not null default 'nascent',  -- nascent | autonomous | dormant
  add column seed_h3 text,                            -- cella seme (centro del cluster)
  add column activity_score numeric default 0;
```

`is_autonomous` → derivabile da `status = 'autonomous'` (mantenere come vista per retrocompatibilità).

### 2.3 Metrica di attività di una zona

```
interaction_score_30d(zone) =
      w_u * distinct_active_users
    + w_x * completed_exchanges
    + w_e * sum( edge_strength(coppie distinte che hanno scambiato) )
```

dove `edge_strength` conta **coppie distinte** (non scambi ripetuti) per misurare la *rete* di interazione,
non il volume di una singola coppia (anti-collusion già a livello geografico). Pesi suggeriti:
`w_u=1, w_x=2, w_e=3` (l'interazione tra persone diverse vale più del volume grezzo).

### 2.4 Algoritmo di clustering (job periodico, es. giornaliero)

Filosofia: **agglomerativo seed-based** con isteresi (soglie diverse per nascere/morire → niente flickering).

```
PARAMETRI (tarabili)
  R_join   = 25 km   raggio massimo per agganciarsi a un cluster esistente
  T_seed   = soglia attività per far nascere un cluster nascente
  T_auto   = soglia attività per diventare autonomous (es. ≥50 utenti attivi/30g + ≥30 scambi)
  T_dormant= soglia sotto cui un autonomous torna dormant (T_dormant < T_auto, isteresi)
  T_split  = un sub-cluster interno che da solo supera T_auto e ha basso flusso
             di interazione verso il resto → si stacca
```

**Passo 1 — Assegnazione celle (espansione).**
Per ogni zona con attività > 0:
- se confina (o è entro `R_join`) con celle di un `urban_area` esistente → si aggrega a quella con
  `activity_score` più alto (attrazione gravitazionale verso il polo più attivo);
- altrimenti, se supera `T_seed`, diventa **seme** di un nuovo cluster `nascent`;
- altrimenti resta orfana → confluisce nella board **country-level** (vedi §4.2).

**Passo 2 — Promozione (autonomia).**
Un cluster `nascent` il cui `activity_score` aggregato ≥ `T_auto` → `status = 'autonomous'`:
ottiene la propria leaderboard e il proprio pool di reward.

**Passo 3 — Frammentazione (split).**
Dentro un `autonomous` molto grande, rilevare sub-cluster densi:
- partizione per *connettività di interazione* (componenti con forte densità interna e **basso edge-flow**
  verso il resto — un min-cut leggero sul grafo zone↔zone pesato da scambi cross-zona);
- se un sub-cluster supera da solo `T_auto` **e** il flusso verso il resto è sotto soglia → si stacca come
  nuovo `autonomous`. Esempio: due città inizialmente unite che crescono indipendentemente.

**Passo 4 — Fusione / dormienza (merge).**
Un `autonomous` che scende sotto `T_dormant` per 2 cicli → `dormant`; le sue celle si riaggregano al cluster
attivo contiguo più vicino (o alla board country-level). L'isteresi `T_dormant < T_auto` evita oscillazioni.

**Passo 5 — Snapshot.** Ogni utente eredita l'`urban_area_id` **dalla cella della sua attività verificata**
(vedi §2.5), non da una scelta libera. Questo chiude EXP-1.

> Nota di scalabilità: tutto avviene su contatori pre-aggregati per cella (rolling 30g, aggiornati
> incrementalmente dai trigger di scambio), non scansionando l'intero storico. Il job tocca solo le celle
> con attività recente.

### 2.5 Appartenenza dell'utente all'area (fix di BUG-1 + EXP-1)

L'`urban_area_id` di un utente **non** deve venire da un selettore client. Deve essere derivato dall'attività
**verificata**:
- alla conclusione di uno scambio (`confirm_pickup`), si registra la cella H3 del luogo di ritiro / della
  posizione dell'oggetto;
- l'area dell'utente = area dove ha la **maggior parte degli scambi completati** nel mese (home cluster
  emergente, non dichiarato).

Così un utente compete dove **agisce davvero**, e l'area-shopping diventa impossibile (dovrebbe completare
scambi reali in quell'area). Il selettore client resta solo per **visualizzare** altre classifiche, non per
determinare il proprio rank.

---

## 3. NUOVA ARCHITETTURA — LEADERBOARD

### 3.1 Principi

1. **Valore, non volume.** Punti solo da scambi *completati*; volume grezzo soggetto a rendimenti decrescenti.
2. **Qualità e affidabilità** entrano nel punteggio (riuso di `get_user_reliability`).
3. **Anti-collusion** strutturale (diversità di controparti).
4. **Reward deflazionario** ancorato alle chiavi realmente bruciate.
5. **Equità nuovi/storici** nel tie-break e nella distribuzione.

### 3.2 Formula di scoring (per evento, accumulata nel mese)

Sostituire i valori fissi con un punteggio composito:

```
score(scambio completato, ruolo) =
      BASE[ruolo]                       -- BASE.owner = 10, BASE.claimer = 12
    * reliability_mult(utente)          -- ∈ [0.6, 1.2], da get_user_reliability
    * counterpart_decay(coppia, mese)   -- 1 / (1 + n_scambi_pregressi_con_questa_coppia_nel_mese)
    * freshness_bonus(coppia)           -- +0.25 una tantum al primo scambio in assoluto tra i due
```

- **`reliability_mult`** = clamp(0.6, 1.2) di `completed / (completed + failed)` mappato linearmente.
  Un utente che fa fallire spesso i ritiri guadagna meno per scambio. Sostituisce/assorbe la penalità
  secca `−10` con un disincentivo continuo (meno gameable).
- **`counterpart_decay`** = rendimenti decrescenti **morbidi** sulla stessa coppia (1°=1, 2°=0.5, 3°=0.33…).
  Sostituisce il cooldown binario a 7 giorni: scambi ripetuti leciti sono ancora premiati, ma il farming a
  coppia è schiacciato. Battezza EXP-2 in modo graduale.
- **`freshness_bonus`** = incentivo a espandere la rete (nuove controparti valgono di più), che rafforza
  anche le metriche di clustering (§2.3).

Mantenere comunque i **cap di velocità** (max eventi/giorno) e il flag `suspicious` come rete di sicurezza
hard contro i bot.

### 3.3 Posizionamento (ranking)

- Ordinamento per `score` mensile DESC **per Urban Area autonoma**.
- **Tie-break equo** (fix INC-2): a parità di score, vince il **maggior numero di controparti distinte**
  (premia la rete reale), poi attività più recente. L'età dell'account **non** è più un fattore.
- I nuovi utenti partono alla pari: il punteggio è puramente mensile (`point_events` già azzera di fatto
  ogni mese via `month_key`).

### 3.4 Reward deflazionario (vincolo economico)

Definizione del **sink reale** per area e mese:

```
NetBurned(area, mese) = Σ chiavi bruciate = numero di pickup completati da claimer NON-premium nell'area
```

Pool distribuito:

```
Pool(area) = max(  floor(β · NetBurned(area)),   BaseFloor(area)  )
  con β = 0.5   (fattore deflazionario: si restituisce al massimo metà di ciò che si è bruciato)
```

- **Componente proporzionale `β·NetBurned`**: per costruzione **< NetBurned** (β<1) ⇒ in ogni area attiva i
  chiavi rilasciate sono **strettamente meno** di quelle spese per entrarci. ✅ vincolo deflazionario.
- **`BaseFloor`** = unica eccezione ammessa: i **top 5** ricevono un minimo garantito (es. `[3,2,1,1,1] = 8`
  chiavi) anche in aree con pochissimi scambi, per **incentivare la partecipazione** nelle aree nascenti.
  Essendo piccolo e attivo solo quando `β·NetBurned < BaseFloor` (aree quasi inattive), l'iniezione
  inflazionaria è limitata e controllata.

**Distribuzione del Pool** ai ranghi con schedule decrescente proporzionale allo score share dei primi K
(es. top 20% dell'area), così il premio segue il merito e non un podio fisso. Pseudocodice:

```
pool = max(floor(0.5 * net_burned), base_floor_total)
winners = top_K_by_score(area)
for w in winners:
    w.keys = max( round(pool * w.score / Σscore(winners)),  base_floor[w.rank] )
# clamp finale: se Σ keys > net_burned (può capitare solo via base_floor in aree morte) → ok, è l'eccezione
```

**Verifica dell'invariante (globale):**
`Σ_area Pool ≤ Σ_area β·NetBurned + Σ_area BaseFloor_attivo`. Il primo termine è `≤ 0.5 · ChiaviBruciateTotali`;
il secondo è limitato dal numero di aree quasi-inattive × 8 chiavi. Finché le aree attive dominano, il sistema
è nettamente deflazionario. Si può monitorare e, se necessario, ridurre `BaseFloor` o subordinarlo a un
minimo di scambi (es. ≥1 scambio completato nell'area) per blindare l'invariante.

### 3.5 Trattamento del Premium

I premium non bruciano chiavi ⇒ non alimentano `NetBurned`. Scelta conservativa raccomandata: le loro
completazioni **danno score** (possono vincere) ma **non gonfiano il Pool** (che resta ancorato alle sole chiavi
reali). Vantaggio: l'invariante deflazionario in **chiavi reali** è garantito anche in aree premium-heavy.
Mitigazione del free-riding: limite 1 sblocco/giorno (già presente) + decay controparti + reliability.

---

## 4. INTEGRAZIONE: UN UNICO SISTEMA

### 4.1 Ciclo di vita unificato (dati che fluiscono tra i moduli)

```
sblocco (claim_item)  ── brucia/blocca chiave ──►  [se completato] confirm_pickup
        │                                                  │
        │                                                  ├─► point_events (score qualità §3.2)
        │                                                  ├─► zones: ++completed, ++edge, set cella utente
        │                                                  └─► NetBurned(area) += 1 (se non-premium)
        ▼                                                  
clustering job (giornaliero) ── legge contatori zone ──► forma/divide/fonde urban_areas (§2.4)
        │
        ▼
finalize mensile ── per ogni area autonoma ──► Pool = f(NetBurned) ──► distribuisce chiavi ai top-K
```

Le Urban Area **non sono solo geografia**: sono il **perimetro di calcolo** sia della classifica sia del pool
di reward. Lo stesso evento (`confirm_pickup`) aggiorna contemporaneamente punti, contatori di clustering e
contabilità del sink. È letteralmente lo stesso fatto economico osservato da tre angolazioni.

### 4.2 Aree nascenti / utenti orfani (scalabilità globale)

Per non lasciare nessuno senza classifica (fix INC-3):
- gli utenti in celle non ancora autonome competono in una board **country-level** (o continent-level)
  finché il loro cluster locale non matura;
- quando il cluster raggiunge `T_auto`, "si stacca" dalla board country e ottiene la propria — naturale
  conseguenza dell'algoritmo di split (§2.4 Passo 2-3). Nessuna città hardcoded.

### 4.3 Modifiche minime ad altri moduli (per coerenza)

1. **`confirm_pickup`**: rimuovere il `+100` legacy (INC-1); registrare la cella H3; incrementare i contatori
   zone e `NetBurned`. Lasciare che sia **solo** `handle_claim_points` (via `point_events`) a gestire i punti.
2. **`user_profiles.points`**: deprecare come "punteggio classifica"; o ricalcolarlo come specchio del mese
   corrente, o mostrare in profilo direttamente `get_user_monthly_*` (allineare `PublicProfile`/`CityLeaderboardStrip`).
3. **Schedulazione** (fix BUG-2): aggiungere cron per il clustering giornaliero, per
   `recompute`/finalize mensile (1° del mese), riusando il pattern di `expire_pending_claims`.
4. **`get_monthly_leaderboard` / `get_user_monthly_rank`**: aggiornare scoring (§3.2) e tie-break (§3.3).
5. **Appartenenza area server-side** (fix BUG-1 + EXP-1): popolare `user_profiles.urban_area_id` dal job,
   non dal client.

Il flusso chiave/scambio (claim → negotiation → pickup/cancel/expire, rimborsi, coda premium) **non viene
toccato** nella sua meccanica: cambiano solo gli *effetti collaterali* (cosa registriamo al completamento).

---

## 5. RISCHI E TRADE-OFF RESIDUI

| Rischio | Descrizione | Mitigazione |
|--------|-------------|-------------|
| Collusion residua | Reti di account che completano scambi reali tra loro | `counterpart_decay` + `freshness_bonus` + cap velocità + `interaction_score` basato su coppie distinte; flag `suspicious` su pattern (stesso device/IP, reciprocità perfetta) |
| Premium free-riding sullo score | Premium guadagna punti senza bruciare chiavi | 1 sblocco/giorno, decay, reliability; pool comunque ancorato alle chiavi reali (non si gonfia) |
| Stabilità del clustering | Confini che oscillano mese su mese | Isteresi `T_auto`/`T_dormant`, job giornaliero ma promozioni/split valutati su finestra 30g |
| Bootstrap aree nuove | Aree con pochi utenti = competizione povera | Board country-level + `BaseFloor` per top 5 |
| Costo computazionale clustering | Min-cut/partizioni su grafo zone | Solo su celle attive, contatori pre-aggregati; H3 rende la contiguità O(1) |
| Eccezione inflazionaria `BaseFloor` | In molte aree morte la somma dei floor potrebbe crescere | Subordinare `BaseFloor` a ≥1 scambio completato; monitorare `Σkeys_emesse / Σkeys_bruciate` come KPI < 1 |
| Tuning dei parametri | β, T_*, pesi sono euristici | Esporli come config DB, partire conservativi (β=0.5), iterare su dati reali |
| Privacy geolocalizzazione | Cella H3 del ritiro è dato sensibile | Risoluzione H3 grossolana (~km), mai esporre la cella esatta in UI |

### KPI di salute del sistema da monitorare
- **Indice deflazionario** = key_reward_emesse / chiavi_bruciate  → deve restare **< 1**.
- % utenti con `urban_area_id` valorizzato (deve tendere al 100% degli attivi).
- Distribuzione score per controparte (rilevazione collusion: code anomale).
- Numero di aree `autonomous` vs `nascent` (crescita organica della copertura).

---

## 6. Sintesi delle priorità di intervento

1. **Sbloccare ciò che è rotto** (BUG-1/2/3, INC-1): popolare `urban_area_id`, schedulare i job mensili,
   togliere il `+100` legacy. Senza questo, la leaderboard "locale" e i reward non esistono.
2. **Invertire l'economia dei reward** (§3.4): da 20/10/5 fisso a `β·NetBurned` deflazionario + `BaseFloor`.
3. **Qualità nello scoring** (§3.2-3.3): reliability, decay controparti, tie-break equo.
4. **Clustering emergente** (§2): introdurre le zone H3 e il job, sostituendo la seed list statica.

I punti 1-2 sono correzioni ad alto impatto e basso costo sull'architettura esistente; i punti 3-4 sono la
riprogettazione vera e propria, da fare in modo incrementale sopra le fondamenta corrette.
