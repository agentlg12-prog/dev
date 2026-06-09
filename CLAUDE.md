# CLAUDE.md — RE-KEY (`treasure-exchange`)

> **Brief operativo per agenti AI** (Claude Code, Cursor, Codex, Lovable…). Leggi **questo per primo**:
> ti dice cos'è il progetto, come girarlo/deployarlo, dov'è il codice e **dove trovare lo stato**.
> Stato corrente → [`docs/STATUS.md`](docs/STATUS.md) · Backlog → [`docs/TODO.md`](docs/TODO.md) · Indice doc → [`docs/README.md`](docs/README.md)

## Cos'è
RE-KEY (ex "RE-TOKEN") — marketplace **zero waste**: gli oggetti sono gratuiti, l'utente paga una **Key** (valuta interna, *non* moneta, non trasferibile, restituita se il ritiro non va a buon fine) per sbloccare/reclamare un oggetto. Tre economie intrecciate: **Key** (hard, acquistate in €), **Punti** (reputazione mensile), **Leaderboard** urbana. Multilingua **it / en / de / es / fr** (primario: italiano).

## Stack
- **Frontend:** Vite + React 18 + TypeScript · shadcn/ui (Radix) + Tailwind · TanStack Query · react-router-dom
- **Backend:** Supabase (Postgres + RLS, Auth, Edge Functions in Deno, Storage)
- **Pagamenti:** Stripe (embedded checkout) — oggi in **test mode**
- **Mappe:** Leaflet / react-leaflet · **Admin charts:** recharts
- **Mobile:** Capacitor (iOS/Android) — wrapper che carica `https://rekey.city`
- **PWA:** vite-plugin-pwa (workbox) · **Test:** vitest + Testing Library · **Lint:** eslint

## Comandi
| Comando | Cosa fa |
|---|---|
| `npm run dev` | dev server Vite — **porta 8080** |
| `npm run build` | build di produzione → `dist/` |
| `npm run preview` | serve `dist/` (vite preview) |
| `npm run lint` | eslint |
| `npm test` | vitest run |

Node 26 è su PATH del Bash tool (`node`/`npm`/`npx` funzionano dalla cartella del progetto).

## Deploy ⚠️ (leggere)
- **Live:** **https://rekey.city** — Cloudflare Workers static assets (`wrangler.toml`, serve `dist/`, modalità SPA).
- **Ogni push su `main` deploya in automatico** via [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml): Node 22 → `npm ci` → `npm run build` → `wrangler deploy` (~1 min).
- Verifica: `gh run list --workflow=deploy.yml`. L'hash del bundle live sta in `<script src="/assets/index-*.js">` dell'HTML servito.
- Android APK: `.github/workflows/build-apk.yml` · iOS: `codemagic.yaml`.
- ⚠️ Le **edge function Supabase NON** vengono deployate dalla CI → deploy manuale con `npx supabase functions deploy <nome>` (la CLI locale è già linkata al progetto e autenticata; dalla cartella padre usare `npx supabase --workdir treasure-exchange functions deploy <nome>`).

## Struttura
```
src/
  pages/            route dell'app (19) + pages/admin/ (dashboard, moderation, users, appeals)
  components/       UI (25) incl. components/ui/ (shadcn)
  contexts/         AuthContext, ThemeContext, ConsentContext  (i18n in i18n/I18nContext)
  hooks/            hook dati/logica (21)
  lib/              utility (consent, stripe, geo, …)
  i18n/             translations.ts (5 lingue) + I18nContext
  integrations/supabase/   client.ts + types.ts  ← AUTO-GENERATI, non editare a mano
  assets/  test/
supabase/
  functions/        edge functions (Deno)
  migrations/        91 migration SQL  ← storiche: NON modificare quelle già applicate
  full_schema.sql · config.toml · rollback/ · tests/
android/  ios/       progetti Capacitor
public/              asset statici
docs/                documentazione (vedi docs/README.md)
```

## Mappa documentazione
- **[`docs/STATUS.md`](docs/STATUS.md)** — stato corrente: cosa è live, in corso, blocker. **Aggiorna qui quando cambia lo stato.**
- **[`docs/TODO.md`](docs/TODO.md)** — backlog completo (priorità + item legali P0–P2).
- [`docs/README.md`](docs/README.md) — indice di tutti i doc.
- [`docs/architecture/REKEY_SYSTEM_DESIGN.md`](docs/architecture/REKEY_SYSTEM_DESIGN.md) — architettura (economie Key/Punti, urban clustering, leaderboard).
- `docs/audits/` — `BUG_AUDIT.md` (bug + fix), `MIGRATION_AUDIT.md` + `LOVABLE_EXIT_PLAN.md` (uscita da Lovable).
- `docs/legal/` — `DPIA.md`, `MODERATION_DSA.md`.
- `.lovable/` — gestita da Lovable, **non autoritativa** (`plan.md` può essere obsoleto). Regole di prodotto in `.lovable/memory/concept/business-model.md`.

## Convenzioni & trappole (leggere prima di toccare il codice)
- **Il clone locale resta indietro** rispetto a `origin/main` (si pusha anche da altri ambienti / agenti cloud): **fai `git fetch` prima** di diagnosticare "cosa c'è in produzione".
- **BetaGate** — l'app è dietro password (`VITE_BETA_PASSWORD`) **solo su rekey.city** (`GATED_HOSTS` in `BetaGate.tsx`): l'alias workers.dev del worker prod, `rekey-dev` e localhost restano aperti. Per testare il gate in browser: `sessionStorage.setItem('rekey_beta_auth','1')` poi reload.
- **Code splitting** in `App.tsx`: `Index` è **eager** (landing → first paint), il resto è `lazy()`. **Ogni componente usato in `<Routes>` deve avere il suo import**: un import mancante = `ReferenceError: X is not defined` = **pagina bianca** (già successo, commit `c65cfe5`). ⚠️ Non fidarti dei tool "rimuovi import inutilizzati": `Index` e le route sono usati **solo nel JSX**, e vengono visti come falsi-positivi.
- **i18n** — ogni stringa visibile passa da `t()`; aggiungi le chiavi in **tutte e 5** le lingue in `src/i18n/translations.ts`.
- **Privacy** — coordinate sfocate (300–500 m) + indirizzo testuale mascherato, protetti via RLS. Non esporre `item_locations` / coordinate esatte nelle SELECT pubbliche.
- `src/integrations/supabase/{client,types}.ts` sono generati — non editare a mano.
- **Env** — `.env` (modello in `.env.example`): `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_PROJECT_ID`, `VITE_BETA_PASSWORD`, `VITE_PAYMENTS_CLIENT_TOKEN`. In CI sono GitHub secrets.

## Per altri agenti
Vedi [`AGENTS.md`](AGENTS.md) (puntatore a questo file).
