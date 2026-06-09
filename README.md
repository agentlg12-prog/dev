# RE-KEY

Marketplace **zero waste**: gli oggetti sono gratuiti, li sblocchi con una **Key**. Web + mobile (Capacitor).
Live: **https://rekey.city**

## Quickstart
```bash
npm install
npm run dev        # http://localhost:8080
```
Crea un file `.env` partendo da [`.env.example`](.env.example) (chiavi Supabase + beta password).

## Stack
Vite · React + TypeScript · Tailwind / shadcn-ui · Supabase · Stripe · Leaflet · Capacitor.

## Script
| | |
|---|---|
| `npm run dev` | dev server (porta 8080) |
| `npm run build` | build di produzione → `dist/` |
| `npm run preview` | anteprima della build |
| `npm run lint` | eslint |
| `npm test` | vitest |

## Deploy
Ogni push su `main` fa partire build + deploy automatico su Cloudflare (vedi [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)).

## Documentazione
- 🤖 **Agenti AI / setup tecnico:** [`CLAUDE.md`](CLAUDE.md) — leggi questo per primo
- 📊 **Stato del progetto:** [`docs/STATUS.md`](docs/STATUS.md)
- 📋 **Backlog:** [`docs/TODO.md`](docs/TODO.md)
- 📚 **Indice documentazione:** [`docs/README.md`](docs/README.md)
