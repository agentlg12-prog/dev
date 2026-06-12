// Focused verification for TODO §2: a premium subscriber's daily unlock must be
// refunded (premium_last_unlock_at -> NULL) when a claim fails the same day —
// symmetric with the +1 Key refund that non-premium claimers already get — but
// ONLY when the claim was made today (the unlock window is per-UTC-day).
// Run: node src/premium-unlock-check.ts
import { createDb, applyMigrations, setSimTime, actAsService } from "./db.ts";
import * as A from "./actions.ts";
import { readFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("../config/baseline.json", import.meta.url), "utf8"));
const pricing = cfg.pricing as A.Pricing;
const milano = cfg.cities[0];

const db = await createDb();
await applyMigrations(db);
await setSimTime(db, new Date("2026-07-01T09:00:00Z"));

const alice = await A.signup(db, { displayName: "Alice", email: "alice@sim.test", city: "Milano", country: "IT", lat: milano.lat, lng: milano.lng });
const bruno = await A.signup(db, { displayName: "Bruno", email: "bruno@sim.test", city: "Milano", country: "IT", lat: milano.lat + 0.01, lng: milano.lng });
await A.subscribe(db, bruno.userId, pricing); // Bruno is premium

let pass = true;
const check = (label: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? "  — " + extra : ""}`);
  if (!ok) pass = false;
};

async function unlockAt(): Promise<number | null> {
  await actAsService(db);
  const r = await db.query<{ u: string | Date | null }>(
    "SELECT premium_last_unlock_at AS u FROM user_profiles WHERE user_id = $1",
    [bruno.userId]
  );
  const u = r.rows[0]?.u;
  return u ? new Date(u).getTime() : null;
}

let itemSeq = 0;
async function publish(): Promise<string> {
  itemSeq++;
  return A.publishItem(db, alice.userId, { title: `Oggetto ${itemSeq}`, category: "arredo", lat: milano.lat, lng: milano.lng });
}

async function claimFailsWith(itemId: string, code: string): Promise<boolean> {
  try {
    await A.claimItem(db, bruno.userId, itemId);
    return false;
  } catch (e) {
    return (e as A.ActionError).code === code;
  }
}

// ── Test 1: claimer gives up the same day → unlock refunded ──────────────────
const a = await publish();
const b = await publish();
const claimA = await A.claimItem(db, bruno.userId, a);
check("premium claim sets the daily unlock", (await unlockAt()) !== null);
check("second claim same day is blocked", await claimFailsWith(b, "premium_daily_limit_reached"));
await A.cancelClaim(db, bruno.userId, claimA); // claimer_giveup
check("claimer give-up refunds the unlock (NULL)", (await unlockAt()) === null);
await A.claimItem(db, bruno.userId, b); // proves the refund actually re-enables a claim
check("can claim again the same day after refund", (await unlockAt()) !== null);

// ── Test 2: owner withdraws the same day → unlock refunded ───────────────────
const c = await publish();
check("third claim same day still blocked", await claimFailsWith(c, "premium_daily_limit_reached"));
// find Bruno's pending claim on item b, owner (Alice) cancels it
await actAsService(db);
const claimB = (await db.query<{ id: string }>(
  "SELECT id FROM claims WHERE item_id = $1 AND claimer_id = $2 AND status = 'pending'",
  [b, bruno.userId]
)).rows[0].id;
await A.cancelClaim(db, alice.userId, claimB); // owner_withdraw
check("owner withdraw refunds the unlock (NULL)", (await unlockAt()) === null);
await A.claimItem(db, bruno.userId, c);
check("can claim again after owner withdraw", (await unlockAt()) !== null);

// ── Test 3: cross-day guard — cancelling YESTERDAY's claim must NOT refund ────
// Bruno currently holds a pending claim on item c, made on 2026-07-01.
await setSimTime(db, new Date("2026-07-02T09:00:00Z")); // next UTC day
const d = await publish();
await A.claimItem(db, bruno.userId, d); // new day → allowed; unlock now = 2026-07-02
// Alice cancels yesterday's claim on item c (created 2026-07-01)
await actAsService(db);
const claimC = (await db.query<{ id: string }>(
  "SELECT id FROM claims WHERE item_id = $1 AND claimer_id = $2 AND status = 'pending'",
  [c, bruno.userId]
)).rows[0].id;
const unlockBefore = await unlockAt();
await A.cancelClaim(db, alice.userId, claimC); // owner_withdraw, but claim is from yesterday
check("cancelling yesterday's claim does NOT clobber today's unlock", (await unlockAt()) === unlockBefore && unlockBefore !== null);
const e2 = await publish();
check("today's unlock still enforced after cross-day cancel", await claimFailsWith(e2, "premium_daily_limit_reached"));

// ── Test 4: expire_pending_claims refunds when the claim expired same day ─────
await setSimTime(db, new Date("2026-07-03T09:00:00Z")); // fresh day
const f = await publish();
const claimF = await A.claimItem(db, bruno.userId, f);
check("unlock set on the new day", (await unlockAt()) !== null);
// force same-day expiry (real window is 3 days; we shorten it to exercise the path)
await actAsService(db);
await db.query("UPDATE claims SET expires_at = sim.now() - interval '1 hour' WHERE id = $1", [claimF]);
const expired = (await db.query<{ n: number }>("SELECT public.expire_pending_claims() AS n")).rows[0].n;
check("expire_pending_claims processed the claim", Number(expired) === 1, `count=${expired}`);
check("same-day expiry refunds the unlock (NULL)", (await unlockAt()) === null);
const status = (await db.query<{ s: string }>("SELECT status AS s FROM claims WHERE id = $1", [claimF])).rows[0].s;
check("expired claim marked cancelled", status === "cancelled", `status=${status}`);

await db.close();
console.log(pass ? "\nPREMIUM-UNLOCK-CHECK: ALL PASS ✅" : "\nPREMIUM-UNLOCK-CHECK: FAILURES ❌");
process.exit(pass ? 0 : 1);
