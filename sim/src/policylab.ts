// Reward calibration lab. The production finalize_monthly_winners distributes
// Pool(area) = max(floor(β·NetBurned), BaseFloor) across the top-K by score.
// This lab replays that distribution over the ACCUMULATED burns/scores with
// different β and base-floor settings, WITHOUT mutating the DB, so you can pick
// a release schedule that keeps the deflation index < 1 while still rewarding.
import type { Db } from "./db.ts";
import { actAsService } from "./db.ts";

export interface PolicyParams {
  beta: number;            // fraction of burned keys returned (deflationary < 1)
  baseFloor: number[];     // guaranteed minimum to top ranks in near-inactive areas
  topK: number;            // how many ranks share the pool
}

export interface PolicyOutcome {
  params: PolicyParams;
  totalBurned: number;
  totalEmitted: number;
  deflationIndex: number;      // emitted / burned — must stay < 1
  areasRewarded: number;
  avgKeysPerWinner: number;
  winnersCount: number;
}

interface AreaAgg {
  areaId: string;
  burned: number;
  scores: number[]; // monthly points per ranked user, desc
}

async function collectAreaAggregates(db: Db, monthKey: string): Promise<AreaAgg[]> {
  await actAsService(db);
  // burns per area
  const burns = await db.query<{ area: string; b: number }>(
    "SELECT urban_area_id AS area, coalesce(sum(amount),0)::int AS b FROM public.token_burns WHERE month_key = $1 AND urban_area_id IS NOT NULL GROUP BY urban_area_id",
    [monthKey]
  );
  const burnedByArea = new Map<string, number>();
  for (const r of burns.rows) burnedByArea.set(r.area, r.b);

  // monthly score per user per area, from point_events (excluding suspicious)
  const scores = await db.query<{ area: string; user_id: string; pts: number }>(
    `SELECT up.urban_area_id AS area, pe.user_id, sum(pe.points)::int AS pts
     FROM public.point_events pe
     JOIN public.user_profiles up ON up.user_id = pe.user_id
     WHERE pe.month_key = $1 AND pe.suspicious = false AND up.urban_area_id IS NOT NULL
     GROUP BY up.urban_area_id, pe.user_id HAVING sum(pe.points) > 0`,
    [monthKey]
  );
  const scoresByArea = new Map<string, number[]>();
  for (const r of scores.rows) {
    const arr = scoresByArea.get(r.area) ?? [];
    arr.push(r.pts);
    scoresByArea.set(r.area, arr);
  }

  const areas = new Set<string>([...burnedByArea.keys(), ...scoresByArea.keys()]);
  const out: AreaAgg[] = [];
  for (const a of areas) {
    out.push({
      areaId: a,
      burned: burnedByArea.get(a) ?? 0,
      scores: (scoresByArea.get(a) ?? []).sort((x, y) => y - x),
    });
  }
  return out;
}

/** Evaluate one policy over a month's aggregates (pure, no DB writes). */
export function evaluatePolicy(areas: AreaAgg[], params: PolicyParams): PolicyOutcome {
  const baseTotal = params.baseFloor.reduce((s, x) => s + x, 0);
  let totalBurned = 0, totalEmitted = 0, areasRewarded = 0, winnersCount = 0;

  for (const area of areas) {
    totalBurned += area.burned;
    if (area.scores.length === 0) continue;
    const pool = Math.max(Math.floor(params.beta * area.burned), baseTotal);
    const winners = area.scores.slice(0, params.topK);
    const sumPts = winners.reduce((s, x) => s + x, 0) || 1;
    let areaEmitted = 0;
    winners.forEach((pts, idx) => {
      let keys: number;
      if (pool >= baseTotal) {
        keys = Math.floor((pool * pts) / sumPts);
        if (idx < 5) keys = Math.max(keys, 1); // top5 guaranteed ≥1 in active areas
      } else {
        keys = params.baseFloor[idx] ?? 0; // near-inactive: base floor only
      }
      if (keys > 0) winnersCount++;
      areaEmitted += keys;
    });
    if (areaEmitted > 0) areasRewarded++;
    totalEmitted += areaEmitted;
  }

  return {
    params,
    totalBurned,
    totalEmitted,
    deflationIndex: totalBurned ? totalEmitted / totalBurned : (totalEmitted ? Infinity : 0),
    areasRewarded,
    avgKeysPerWinner: winnersCount ? Math.round((totalEmitted / winnersCount) * 100) / 100 : 0,
    winnersCount,
  };
}

/** Sweep a grid of β values for all months seen, returning a calibration table. */
export async function calibrate(db: Db, monthKeys: string[], betas = [0.25, 0.5, 0.75, 1.0]): Promise<PolicyOutcome[]> {
  const baseFloor = [3, 2, 1, 1, 1];
  const aggsByMonth = new Map<string, AreaAgg[]>();
  for (const mk of monthKeys) aggsByMonth.set(mk, await collectAreaAggregates(db, mk));

  const outcomes: PolicyOutcome[] = [];
  for (const beta of betas) {
    // sum across all months
    const merged: PolicyOutcome = {
      params: { beta, baseFloor, topK: 20 },
      totalBurned: 0, totalEmitted: 0, deflationIndex: 0, areasRewarded: 0, avgKeysPerWinner: 0, winnersCount: 0,
    };
    let winnerKeySum = 0;
    for (const mk of monthKeys) {
      const o = evaluatePolicy(aggsByMonth.get(mk)!, { beta, baseFloor, topK: 20 });
      merged.totalBurned += o.totalBurned;
      merged.totalEmitted += o.totalEmitted;
      merged.areasRewarded += o.areasRewarded;
      merged.winnersCount += o.winnersCount;
      winnerKeySum += o.totalEmitted;
    }
    merged.deflationIndex = merged.totalBurned ? Math.round((merged.totalEmitted / merged.totalBurned) * 10000) / 10000 : 0;
    merged.avgKeysPerWinner = merged.winnersCount ? Math.round((winnerKeySum / merged.winnersCount) * 100) / 100 : 0;
    outcomes.push(merged);
  }
  return outcomes;
}
