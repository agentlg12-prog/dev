# Documentazione RE-KEY

Indice di tutta la documentazione del progetto. Punto di partenza per gli agenti: [`/CLAUDE.md`](../CLAUDE.md).

## Stato & lavori (file "vivi" — tienili aggiornati)
| Doc | Scopo | Stato |
|---|---|---|
| [STATUS.md](./STATUS.md) | **Snapshot dello stato corrente**: cosa è live, in corso, blocker | 🟢 vivo — aggiorna a ogni cambio rilevante |
| [TODO.md](./TODO.md) | Backlog completo (priorità + item legali P0–P2) | 🟢 vivo |

## Architettura
| Doc | Scopo | Stato |
|---|---|---|
| [architecture/REKEY_SYSTEM_DESIGN.md](./architecture/REKEY_SYSTEM_DESIGN.md) | Architettura del sistema: economie Key/Punti, urban clustering, leaderboard | 🟡 riferimento |

## Audit & migrazione (storici)
| Doc | Scopo | Stato |
|---|---|---|
| [audits/BUG_AUDIT.md](./audits/BUG_AUDIT.md) | Bug trovati + fix applicati + piano di audit | 🟡 storico/riferimento |
| [audits/MIGRATION_AUDIT.md](./audits/MIGRATION_AUDIT.md) | Audit migrazione Lovable → Cloudflare (3 giu 2026) | ⚪ storico |
| [audits/LOVABLE_EXIT_PLAN.md](./audits/LOVABLE_EXIT_PLAN.md) | Piano per eliminare la dipendenza da `LOVABLE_API_KEY` | 🟡 in corso |

## Legale & compliance
| Doc | Scopo | Stato |
|---|---|---|
| [legal/DPIA.md](./legal/DPIA.md) | Data Protection Impact Assessment (GDPR art. 35) — sorgente della pagina `/dpia` | 🟡 da validare legalmente |
| [legal/MODERATION_DSA.md](./legal/MODERATION_DSA.md) | Policy moderazione + Notice & Action (DSA) — sorgente della pagina `/moderation-info` | 🟡 riferimento |

---

> **Nota:** la cartella `.lovable/` è gestita da Lovable e **non è autoritativa** (`.lovable/plan.md` può essere obsoleto). Le regole di prodotto stabili stanno in `.lovable/memory/concept/business-model.md`.
