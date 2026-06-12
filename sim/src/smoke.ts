// End-to-end smoke test of the core flows on a handful of users.
import { createDb, applyMigrations, setSimTime, getSimTime, actAsService } from "./db.ts";
import * as A from "./actions.ts";
import { runFrequentJobs } from "./cronrunner.ts";
import { readFileSync } from "node:fs";

const cfg = JSON.parse(readFileSync(new URL("../config/baseline.json", import.meta.url), "utf8"));
const pricing = cfg.pricing as A.Pricing;

const db = await createDb();
await applyMigrations(db);
await setSimTime(db, new Date("2026-07-01T09:00:00Z"));
console.log("DB ready, sim time:", (await getSimTime(db)).toISOString());

const milano = cfg.cities[0];
const alice = await A.signup(db, { displayName: "Alice", email: "alice@sim.test", city: "Milano", country: "IT", lat: milano.lat, lng: milano.lng });
const bruno = await A.signup(db, { displayName: "Bruno", email: "bruno@sim.test", city: "Milano", country: "IT", lat: milano.lat + 0.01, lng: milano.lng });
const carla = await A.signup(db, { displayName: "Carla", email: "carla@sim.test", city: "Roma", country: "IT", lat: 41.9, lng: 12.49 });
console.log("signup OK — alice area:", alice.urbanAreaId?.slice(0, 8), "carla area:", carla.urbanAreaId?.slice(0, 8));

// Alice publishes a chair
const item1 = await A.publishItem(db, alice.userId, { title: "Sedia di legno", category: "arredo", lat: milano.lat, lng: milano.lng });
console.log("publish OK:", item1.slice(0, 8));

// Bruno has 0 keys → claim must fail with insufficient_tokens
try {
  await A.claimItem(db, bruno.userId, item1);
  console.log("BUG?! claim with 0 keys succeeded");
} catch (e) {
  console.log("claim with 0 keys →", (e as A.ActionError).code, "(expected)");
}

// Bruno buys a 5-pack via the webhook path, then claims
const p = await A.purchasePack(db, bruno.userId, "token_5", pricing);
console.log("purchase OK, credited:", p.credited, "gross:", A.packGross(pricing, "token_5"), "EUR");
const claim1 = await A.claimItem(db, bruno.userId, item1);
console.log("claim OK:", claim1.slice(0, 8));

// replay the same Stripe event → must NOT credit twice (service path: webhook)
await actAsService(db);
const replay = await db.query<{ credited: boolean }>(
  "SELECT public.credit_keys_for_stripe_event($1, $2, 5, NULL, $3) AS credited", [p.eventId, bruno.userId, p.paymentIntentId]
);
console.log("stripe replay credited:", replay.rows[0].credited, "(must be false)");

// messages flow: bruno asks, alice replies (clears the 72h expiry)
await A.sendMessage(db, bruno.userId, claim1, item1, "Ciao! Quando posso passare?");
await A.sendMessage(db, alice.userId, claim1, item1, "Domani alle 18 va bene");
const exp = await db.query<{ e: string | null }>("SELECT expires_at::text AS e FROM claims WHERE id = $1", [claim1]);
console.log("expiry after owner reply:", exp.rows[0].e, "(null = cleared)");

// reveal + confirm pickup
await A.revealPickupAddress(db, alice.userId, claim1, item1);
await A.confirmPickup(db, bruno.userId, claim1);
await actAsService(db);
const st = await db.query<{ s: string }>("SELECT status AS s FROM items WHERE id = $1", [item1]);
const bal = await db.query<{ b: number }>("SELECT balance AS b FROM user_tokens WHERE user_id = $1", [bruno.userId]);
console.log("item status:", st.rows[0].s, "| bruno balance:", bal.rows[0].b, "(5 bought − 1 burned = 4)");
const burns = await db.query<{ n: string }>("SELECT count(*)::text AS n FROM token_burns");
console.log("token_burns rows:", burns.rows[0].n);

// premium: carla subscribes, gets 1 free unlock/day
await A.subscribe(db, carla.userId, pricing);
const item2 = await A.publishItem(db, alice.userId, { title: "Lampada vintage", category: "arredo", lat: milano.lat, lng: milano.lng });
const item3 = await A.publishItem(db, alice.userId, { title: "Libro di cucina", category: "libri", lat: milano.lat, lng: milano.lng });
const claim2 = await A.claimItem(db, carla.userId, item2);
console.log("premium claim OK (free):", claim2.slice(0, 8));
try {
  await A.claimItem(db, carla.userId, item3);
  console.log("BUG?! second premium unlock same day succeeded");
} catch (e) {
  console.log("second premium unlock same day →", (e as A.ActionError).code, "(expected)");
}

// expiry: carla cancels nothing; let claim2 expire (no owner reply) after 72h
await setSimTime(db, new Date("2026-07-05T10:00:00Z"));
await runFrequentJobs(db, 4);
await actAsService(db);
const c2 = await db.query<{ s: string; r: string | null }>("SELECT status AS s, cancellation_reason AS r FROM claims WHERE id = $1", [claim2]);
const i2 = await db.query<{ s: string }>("SELECT status AS s FROM items WHERE id = $1", [item2]);
console.log("claim2 after 72h:", c2.rows[0].s, "/", c2.rows[0].r, "| item2:", i2.rows[0].s);

// republish the failed item
await A.republishItem(db, alice.userId, item2);
console.log("republish OK");

// chargeback probe on bruno's purchase (BUG-33 fixed: revocation must now fire
// via the webhook glue — payment_intent match — and clamp the balance to 0).
await actAsService(db); // read truth unfiltered by RLS (prev step impersonated alice)
const balBefore = await db.query<{ b: number }>("SELECT balance AS b FROM user_tokens WHERE user_id = $1", [bruno.userId]);
const cbRes = (await A.chargeback(db, bruno.userId, p, pricing, "token_5", "dispute")) as { revoked: number };
await actAsService(db);
const balAfter = await db.query<{ b: number }>("SELECT balance AS b FROM user_tokens WHERE user_id = $1", [bruno.userId]);
console.log("chargeback result:", JSON.stringify(cbRes), "| balance", balBefore.rows[0].b, "→", balAfter.rows[0].b);
console.log("  revoked > 0:", cbRes.revoked > 0, "(BUG-33: must be true) | balance clamped to 0:", balAfter.rows[0].b === 0);
// a 2nd event for the same payment_intent (dispute.closed) must be idempotent: revoke nothing
const cbAgain = (await A.chargeback(db, bruno.userId, p, pricing, "token_5", "dispute")) as { revoked: number };
console.log("  second dispute idempotent:", cbAgain.revoked === 0, "(must be true)");

// leaderboard sanity
await actAsService(db);
const lb = await db.query("SELECT * FROM public.get_monthly_leaderboard(NULL, to_char(sim.now(), 'YYYY-MM'), 10)");
console.log("leaderboard rows:", lb.rows.length, JSON.stringify(lb.rows[0] ?? {}));

await db.close();
console.log("SMOKE DONE");
