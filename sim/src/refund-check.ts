// Focused verification for BUG-33: refund/chargeback Key revocation must fire
// through the webhook GLUE (payment_intent extraction), not just the raw RPC.
// The full smoke.ts dies earlier on a pre-existing republish_item failure, so this
// exercises only the credit→revoke money path. Run: node src/refund-check.ts
import { createDb, applyMigrations, setSimTime, actAsService } from "./db.ts";
import * as A from "./actions.ts";
import { readFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("../config/baseline.json", import.meta.url), "utf8"));
const pricing = cfg.pricing as A.Pricing;

const db = await createDb();
await applyMigrations(db);
await setSimTime(db, new Date("2026-07-01T09:00:00Z"));

const milano = cfg.cities[0];
const bruno = await A.signup(db, { displayName: "Bruno", email: "bruno@sim.test", city: "Milano", country: "IT", lat: milano.lat, lng: milano.lng });

let pass = true;
const check = (label: string, ok: boolean, extra = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? "  — " + extra : ""}`);
  if (!ok) pass = false;
};

async function balance(): Promise<number> {
  await actAsService(db);
  const r = await db.query<{ b: number }>("SELECT balance AS b FROM user_tokens WHERE user_id = $1", [bruno.userId]);
  return r.rows[0]?.b ?? 0;
}

// 1) buy a 5-pack THROUGH the webhook glue
const p = await A.purchasePack(db, bruno.userId, "token_5", pricing);
check("credit went through (5 keys)", p.credited === true && (await balance()) === 5, `balance=${await balance()}`);

// the glue must have captured the payment_intent on the ledger row (the whole point)
await actAsService(db);
const led = await db.query<{ pi: string | null; ch: string | null }>(
  "SELECT stripe_payment_intent AS pi, stripe_charge_id AS ch FROM key_credits WHERE stripe_event_id = $1",
  [p.eventId]
);
check("ledger stored payment_intent (not null)", led.rows[0]?.pi === p.paymentIntentId, `pi=${led.rows[0]?.pi}`);

// 2) chargeback (Dispute: data.object.id = dp_…, must still match via payment_intent)
const r1 = (await A.chargeback(db, bruno.userId, p, pricing, "token_5", "dispute")) as { revoked: number };
check("dispute revoked the keys", r1.revoked === 5, `revoked=${r1.revoked}`);
check("balance clamped to 0 after revoke", (await balance()) === 0, `balance=${await balance()}`);

// 3) second event for same payment_intent (dispute.closed) is idempotent
const r2 = (await A.chargeback(db, bruno.userId, p, pricing, "token_5", "dispute")) as { revoked: number };
check("second dispute is idempotent (revokes 0)", r2.revoked === 0, `revoked=${r2.revoked}`);

// 4) refund kind (Charge: data.object.id = ch_…) on a fresh purchase also revokes
const q = await A.purchasePack(db, bruno.userId, "token_5", pricing);
const r3 = (await A.chargeback(db, bruno.userId, q, pricing, "token_5", "refund")) as { revoked: number };
check("charge.refunded path also revokes", r3.revoked === 5, `revoked=${r3.revoked}`);

await db.close();
console.log(pass ? "\nREFUND-CHECK: ALL PASS ✅" : "\nREFUND-CHECK: FAILURES ❌");
process.exit(pass ? 0 : 1);
