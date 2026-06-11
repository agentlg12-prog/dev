// Daily invariant checks: structural/economic properties that must always hold.
// Each violation is recorded as a finding. Runs as the service role so it sees
// every row, unfiltered by RLS.
import type { Db } from "./db.ts";
import { actAsService } from "./db.ts";
import { recordFinding } from "./actions.ts";

interface Check {
  code: string;
  severity: "critical" | "high" | "medium" | "low";
  detail: string;
  sql: string; // must return rows ONLY when violated; first row used as context
}

const CHECKS: Check[] = [
  {
    code: "negative_key_balance",
    severity: "critical",
    detail: "Un saldo chiavi è negativo: la spesa ha superato il credito.",
    sql: "SELECT user_id, balance FROM public.user_tokens WHERE balance < 0 LIMIT 5",
  },
  {
    code: "available_item_with_pending_claim",
    severity: "high",
    detail: "Un item risulta 'available' ma ha un claim 'pending' attivo (stato incoerente, doppio sblocco possibile).",
    sql: `SELECT i.id AS item_id, count(c.id) AS pending
          FROM public.items i JOIN public.claims c ON c.item_id = i.id AND c.status = 'pending'
          WHERE i.status = 'available' GROUP BY i.id LIMIT 5`,
  },
  {
    code: "multiple_pending_claims_per_item",
    severity: "critical",
    detail: "Un item ha più di un claim 'pending' simultaneo (race nel claim_item → doppia assegnazione).",
    sql: `SELECT item_id, count(*) AS n FROM public.claims WHERE status = 'pending'
          GROUP BY item_id HAVING count(*) > 1 LIMIT 5`,
  },
  {
    code: "completed_claim_multiple_burns",
    severity: "high",
    detail: "Un claim completato ha più di un token_burn associato (doppia bruciatura).",
    sql: `SELECT claim_id, count(*) AS n FROM public.token_burns WHERE claim_id IS NOT NULL
          GROUP BY claim_id HAVING count(*) > 1 LIMIT 5`,
  },
  {
    code: "orphan_claim_without_item",
    severity: "high",
    detail: "Esiste un claim che punta a un item inesistente (FK/cascata incoerente).",
    sql: `SELECT c.id AS claim_id, c.item_id FROM public.claims c
          LEFT JOIN public.items i ON i.id = c.item_id WHERE i.id IS NULL LIMIT 5`,
  },
  {
    code: "claimed_item_not_completed",
    severity: "medium",
    detail: "Un item è in stato 'claimed' ma il suo claim non è 'completed'.",
    sql: `SELECT i.id AS item_id FROM public.items i
          WHERE i.status = 'claimed'
            AND NOT EXISTS (SELECT 1 FROM public.claims c WHERE c.item_id = i.id AND c.status = 'completed')
          LIMIT 5`,
  },
  {
    code: "active_subscription_expired_period",
    severity: "medium",
    detail: "Una subscription è 'active' ma current_period_end è nel passato (Premium potenzialmente attivo per sempre).",
    sql: `SELECT user_id, current_period_end FROM public.subscriptions
          WHERE status = 'active' AND current_period_end IS NOT NULL AND current_period_end < sim.now() LIMIT 5`,
  },
  {
    code: "burn_without_completed_claim",
    severity: "high",
    detail: "Esiste un token_burn il cui claim non è completato (chiave bruciata senza scambio concluso).",
    sql: `SELECT b.id AS burn_id, b.claim_id FROM public.token_burns b
          LEFT JOIN public.claims c ON c.id = b.claim_id
          WHERE b.claim_id IS NOT NULL AND (c.id IS NULL OR c.status <> 'completed') LIMIT 5`,
  },
];

export interface InvariantResult {
  violated: { code: string; severity: string; count: number; sample: unknown }[];
}

export async function checkInvariants(db: Db, simDay: number): Promise<InvariantResult> {
  await actAsService(db);
  const result: InvariantResult = { violated: [] };
  for (const c of CHECKS) {
    let rows: unknown[];
    try {
      const r = await db.query(c.sql);
      rows = r.rows;
    } catch (e) {
      await db.exec("ROLLBACK;").catch(() => {});
      // a check that itself fails to run is a schema-level finding
      await recordFinding(db, {
        simDay, severity: "medium", source: "invariant", code: `check_error:${c.code}`,
        detail: `La query dell'invariante ${c.code} è fallita: ${(e as Error).message}`,
      });
      continue;
    }
    if (rows.length > 0) {
      result.violated.push({ code: c.code, severity: c.severity, count: rows.length, sample: rows[0] });
      await recordFinding(db, {
        simDay, severity: c.severity, source: "invariant", code: c.code, detail: c.detail,
        context: { sample: rows[0], matched_rows: rows.length },
      });
    }
  }
  return result;
}

/**
 * Monthly deflationary KPI: emitted reward keys must be ≤ burned keys
 * (design invariant: key_reward_emesse / chiavi_bruciate < 1). Returns the ratio
 * and records a finding if it is ever violated.
 */
export async function checkDeflationKPI(db: Db, simDay: number, monthKey: string): Promise<{ burned: number; emitted: number; ratio: number }> {
  await actAsService(db);
  const burned = await db.query<{ n: number }>(
    "SELECT coalesce(sum(amount),0)::int AS n FROM public.token_burns WHERE month_key = $1", [monthKey]
  );
  const emitted = await db.query<{ n: number }>(
    "SELECT coalesce(sum(tokens_awarded),0)::int AS n FROM public.monthly_winners WHERE month_key = $1", [monthKey]
  );
  const b = burned.rows[0].n, e = emitted.rows[0].n;
  const ratio = b === 0 ? (e === 0 ? 0 : Infinity) : e / b;
  if (ratio > 1) {
    await recordFinding(db, {
      simDay, severity: "high", source: "invariant", code: "deflation_index_above_1",
      detail: `Indice deflazionario > 1 nel mese ${monthKey}: emesse ${e} chiavi a fronte di ${b} bruciate. Il sistema sta inflazionando.`,
      context: { monthKey, burned: b, emitted: e, ratio },
    });
  }
  return { burned: b, emitted: e, ratio };
}
