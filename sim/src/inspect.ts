// One-off introspection helper for development of the action layer.
import { createDb, applyMigrations } from "./db.ts";

const db = await createDb();
await applyMigrations(db);

const tables = ["items", "item_locations", "claims", "user_profiles", "user_tokens", "subscriptions", "urban_areas", "token_burns", "monthly_winners", "point_events"];
for (const t of tables) {
  const r = await db.query<{ column_name: string; data_type: string; column_default: string | null; is_nullable: string }>(
    `SELECT column_name, data_type, column_default, is_nullable
     FROM information_schema.columns WHERE table_schema='public' AND table_name=$1 ORDER BY ordinal_position`,
    [t]
  );
  console.log(`\n== ${t} ==`);
  for (const c of r.rows) {
    console.log(`  ${c.column_name} ${c.data_type}${c.is_nullable === "NO" ? " NOT NULL" : ""}${c.column_default ? " DEFAULT " + c.column_default.slice(0, 50) : ""}`);
  }
}

const fns = await db.query<{ name: string; args: string; rettype: string }>(
  `SELECT p.proname AS name, pg_get_function_identity_arguments(p.oid) AS args, pg_get_function_result(p.oid) AS rettype
   FROM pg_proc p JOIN pg_namespace ns ON ns.oid = p.pronamespace
   WHERE ns.nspname='public' AND p.proname = ANY($1)
   ORDER BY p.proname`,
  [["claim_item", "cancel_claim", "confirm_pickup", "expire_pending_claims", "has_active_subscription", "finalize_monthly_winners", "resolve_urban_area", "register_user_urban_area", "recompute_clusters", "get_monthly_leaderboard", "republish_item", "add_user_keys", "credit_keys_for_stripe_event", "revoke_keys_for_charge_event", "get_user_reliability", "award_points"]]
);
console.log("\n== functions ==");
for (const f of fns.rows) console.log(`  ${f.name}(${f.args}) -> ${f.rettype}`);

const areas = await db.query<{ n: string }>("SELECT count(*)::text AS n FROM public.urban_areas");
console.log(`\nurban_areas seeded: ${areas.rows[0].n}`);
await db.close();
