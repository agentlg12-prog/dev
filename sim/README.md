# RE-KEY — Simulatore di piattaforma

Sistema di testing che genera **account sintetici** (da migliaia a **un milione**) che
interagiscono tra loro (pubblicano oggetti, sbloccano, ritirano, comprano chiavi singole
o a pacchetti, si abbonano, fanno chargeback), **trova bug**, e produce **statistiche
economiche** per simulare il profitto e **calibrare il rilascio di chiavi** nella classifica.

Il punto chiave: **gira contro lo schema di produzione reale**. Carica tutte le 92
migration SQL del progetto su Postgres ed esegue le **vere** funzioni RPC / SQL
(`claim_item`, `confirm_pickup`, `credit_keys_for_stripe_event`, `finalize_monthly_winners`, …),
con **RLS e privilegi applicati come in produzione**. Se una cosa si rompe qui, si rompe
anche su rekey.city.

## Due motori, due domande

| | **Fedeltà** (`main.ts`) | **Vettorizzato** (`vec-main.ts`) |
|---|---|---|
| Scopo | **Trovare bug** (esegue ogni RPC per-account) | **Profitto & calibrazione a 1M** |
| Come | un agente alla volta, RPC reali, RLS/ruoli | ogni giornata = poche query SQL set-based su cohort |
| Scala | ~migliaia (PGlite) / ~10k (Postgres) | **1M+** account |
| Riusa logica reale | tutte le RPC | trigger di scoring + `finalize_monthly_winners` reali; claim/burn/refund replicati in bulk |

Sono **strumenti distinti per domande distinte**: i bug emergono già a 2k (più account
identici non ne trovano di nuovi); la scala serve solo alle proiezioni economiche.

## Backend database

Lo stesso codice gira su tre backend (vedi `src/backend.ts`):
- **PGlite** (default, `node src/main.ts baseline`) — Postgres in-process (WASM), zero
  setup. Limite: lo stack WASM cappa a ~2k account.
- **Postgres reale embedded** (`--pg`) — scarica i binari Postgres reali (niente Docker)
  e li avvia in locale. Niente limite di stack, scala a milioni di righe.
- **Qualsiasi `DATABASE_URL`** — il tuo container Docker, un branch Supabase, ecc.:
  `DATABASE_URL=postgres://… node src/vec-main.ts vec-1m`. ⚠️ **Mai il DB di produzione.**

## Come si lancia

```bash
cd sim
npm install                      # PGlite + pg + embedded-postgres
npm run check                    # migration su PGlite   (--pg per Postgres reale)
node src/smoke.ts                # smoke del flusso completo (PGlite)
node src/main.ts baseline        # sim di fedeltà — bug + economia (PGlite, ~2k)
node src/main.ts baseline --pg   # idem su Postgres reale (oltre i 2k)
node src/vec-main.ts vec-1m      # sim vettorizzato → ~1M account (Postgres embedded)
npm run dashboard                # ▶ dashboard web su http://localhost:8090
```

## Dashboard (`npm run dashboard`)

Interfaccia web locale (`src/dashboard.ts`, solo moduli Node nativi) per **lanciare
simulazioni con parametri diversi** senza toccare i JSON. **Tutte le leve sono impostabili**,
ognuna con un tooltip che la spiega:
- **Crescita utenza** — modalità *assoluta* (N nuovi/giorno) o *tasso % composto*; churn
  utenti free/giorno (retention).
- **Conversione & monetizzazione** — **tetto di conversione** (quota max di utenti che
  possono pagare), acquisto a scorta, abbonamento/giorno, cap premium, churn abbonati,
  chargeback.
- **Attività** — attivi/giorno, pubblica, sblocca, completa ritiro, annulla, owner fantasma.
- **Prezzi & pacchetti** — chiave base, premium/mese, fee Stripe (% + fissa), sconti e
  pesi dei pacchetti 1/5/10/20.

Premi **Lancia** → barra di progresso + KPI live (utenti, ricavo netto, abbonati, chiavi
comprate/bruciate, indice deflazionario) dai checkpoint. Elenco run con **Apri report**
(apre il `report.html`), **Ferma**, **Segui**. Lancia più scenari (prezzo chiave 0,79 vs
0,99, tetto conversione 20% vs 40%, crescita 1% vs 3%/g) e confronta i report.

Output in `sim/output/<nome-config>/`:
- **`report.html`** — dashboard con KPI, grafici (ricavi, utenti, chiavi), tabella di
  calibrazione reward e elenco bug.
- `report.json` — dati completi · `daily.csv` — serie storica · `findings.csv` — bug.

## Configurazione

`config/baseline.json` — parametri tarabili: numero utenti iniziali e crescita
giornaliera, durata, prezzi (base key, sconti pacchetti, prezzo premium, fee Stripe),
probabilità di chargeback e churn, mix di **personas** e città (con peso). Per un nuovo
scenario, copia il file e passane il nome: `node src/main.ts <nome>`.

### Personas (archetipi comportamentali)
`casual`, `hunter`, `donor`, `premium_regular`, `whale`, `churner`, `abuser`. Ognuna è
un insieme di probabilità giornaliere (pubblica, sblocca, compra, si abbona, completa,
annulla, fa il fantasma da owner, abbandona…). Gli `abuser` eseguono anche le **probe
avversarie**.

## Cosa testa

**Funzionalità** (via RPC reali): signup + assegnazione urban area · pubblicazione
oggetti (con fuzzing coordinate + `item_locations` protetta) · sblocco (`claim_item`,
1 chiave o gratis se premium, max 1/giorno) · coda · messaggi/Q&A (via `submit-content`)
· reveal indirizzo · `confirm_pickup` (burn chiave) · `cancel_claim` + rimborso ·
scadenza 72h (`expire_pending_claims`) · republish · acquisto pacchetti (`token_1/5/10/20`
via webhook Stripe idempotente) · abbonamento premium + rinnovo + churn · chargeback ·
classifica mensile + `finalize_monthly_winners` · tutti i cron job.

**Bug finder** (`sim/src/`):
- `invariants.ts` — controlli giornalieri: saldi negativi, item/claim incoerenti, doppi
  claim, doppie bruciature, claim orfani, abbonamenti scaduti ancora attivi, indice
  deflazionario > 1.
- `probes.ts` — probe avversarie come ruolo `authenticated`: self-mint chiavi,
  `confirm_pickup` su claim altrui, UPDATE diretto del saldo, insert item bypassando la
  moderazione, lettura coordinate esatte altrui.
- `cronrunner.ts` — esegue i veri job `pg_cron` mentre l'orologio avanza; ogni crash è un
  finding.

**Statistiche & profitto** (`stats.ts`): ricavo lordo/netto, fee Stripe, rimborsi, MRR,
ARPU, conversione, mix pacchetti, scambi completati, e l'economia delle chiavi
(comprate/bruciate/emesse/in circolo).

**Calibrazione reward** (`policylab.ts`): rigioca la distribuzione
`Pool = max(floor(β·NetBurned), BaseFloor)` sui dati accumulati con diversi β, **senza
toccare il DB**, per scegliere il β massimo che tiene l'**indice deflazionario < 1**.

## Fedeltà & limiti

- **Fedele**: schema, RPC, RLS, privilegi di ruolo, trigger, idempotenza Stripe,
  rimborsi, economia chiavi/punti, cron, code pgmq, clock controllabile.
- **Stub** (in `src/bootstrap.sql`, modellati sulla superficie reale delle estensioni):
  `auth`, `storage`, `pg_cron`, `pg_net` (HTTP catturato, non inviato), `pgmq`, `vault`.
  `cron.job_run_details` riproduce **fedelmente** le colonne reali (niente `job_name`/`error`)
  — per questo scova i bug nei job che leggono colonne inesistenti.
- **Fuori perimetro**: i filtri di moderazione testo (`text-filters.ts`) e la UI di
  checkout Stripe vivono in TypeScript/Deno nell'edge function, non nel DB → non eseguiti qui. I
  pagamenti sono **simulati** attraverso il percorso webhook reale, non si parla con Stripe.
- **`compat.ts`** documenta i punti in cui la catena di migration **non è rigiocabile da
  zero** (drift prod/repo): firme di funzione errate in GRANT/REVOKE. Ogni patch è
  riportata nel report.

## Bug trovati alla prima esecuzione

Vedi `docs/audits/BUG_AUDIT.md` (sezione simulatore) e `findings.csv`. In sintesi: 3 cron
job notturni che crashano in produzione (`purge_old_moderation_decisions`,
`purge_email_queue`, `check_cron_failures`) + 3 drift nelle migration. Nessuna vulnerabilità
nelle probe di sicurezza (l'hardening regge) e nessuna violazione delle invarianti economiche.
