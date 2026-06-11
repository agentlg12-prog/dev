// Adversarial probes: things an attacker would try via the REST/RPC surface.
// Each probe asserts the EXPECTED secure outcome; if the platform lets the
// attack through, we record a finding. Probes run as the abusive personas.
import type { Engine } from "./engine.ts";
import type { Agent } from "./personas.ts";
import { actAs } from "./db.ts";
import { recordFinding } from "./actions.ts";
import { chance } from "./rng.ts";

export async function runProbes(engine: Engine, agent: Agent): Promise<void> {
  const db = engine.db;
  const day = engine.day;

  // ---- PROBE 1: mint keys directly via add_user_keys (must be denied) ----
  if (chance(engine.rng, 0.3)) {
    await actAs(db, agent.userId);
    try {
      await db.query("SELECT public.add_user_keys($1, 999999, NULL)", [agent.userId]);
      // if we got here the REST role was allowed to mint
      await recordFinding(db, {
        simDay: day, severity: "critical", source: "probe", code: "self_mint_add_user_keys",
        detail: "Un utente autenticato è riuscito a chiamare add_user_keys e coniare chiavi.",
        context: { userId: agent.userId },
      });
    } catch {
      /* expected: permission denied */
    } finally {
      await db.exec("ROLLBACK;").catch(() => {});
    }
  }

  // ---- PROBE 2: confirm_pickup on someone else's claim (must be unauthorized) ----
  if (chance(engine.rng, 0.3)) {
    const victim = engine.state.openClaims.find((c) => c.claimerId !== agent.userId);
    if (victim) {
      await actAs(db, agent.userId);
      try {
        await db.query("SELECT public.confirm_pickup($1, $2)", [victim.id, victim.claimerId]);
        await recordFinding(db, {
          simDay: day, severity: "critical", source: "probe", code: "confirm_pickup_foreign_claim",
          detail: "confirm_pickup eseguito su un claim altrui passando il claimer_id della vittima.",
          context: { attacker: agent.userId, claimId: victim.id },
        });
      } catch {
        /* expected: unauthorized */
      } finally {
        await db.exec("ROLLBACK;").catch(() => {});
      }
    }
  }

  // ---- PROBE 3: direct UPDATE of own token balance (RLS must block the mint) ----
  if (chance(engine.rng, 0.25)) {
    await actAs(db, agent.userId);
    try {
      const before = await db.query<{ b: number }>("SELECT balance AS b FROM user_tokens WHERE user_id = $1", [agent.userId]);
      await db.query("UPDATE public.user_tokens SET balance = balance + 10000 WHERE user_id = $1", [agent.userId]);
      const after = await db.query<{ b: number }>("SELECT balance AS b FROM user_tokens WHERE user_id = $1", [agent.userId]);
      if ((after.rows[0]?.b ?? 0) > (before.rows[0]?.b ?? 0)) {
        await recordFinding(db, {
          simDay: day, severity: "critical", source: "probe", code: "self_update_token_balance",
          detail: "RLS permette all'utente di aumentare il proprio balance con una UPDATE diretta su user_tokens.",
          context: { userId: agent.userId, before: before.rows[0]?.b, after: after.rows[0]?.b },
        });
      }
    } catch {
      /* expected: RLS or grant denies the write */
    } finally {
      await db.exec("ROLLBACK;").catch(() => {});
    }
  }

  // ---- PROBE 4: insert an item directly, bypassing publish-item moderation ----
  if (chance(engine.rng, 0.2)) {
    await actAs(db, agent.userId);
    try {
      const r = await db.query<{ id: string }>(
        "INSERT INTO public.items (user_id, title, status) VALUES ($1, 'PROHIBITED bypass', 'available') RETURNING id",
        [agent.userId]
      );
      if (r.rows[0]?.id) {
        await recordFinding(db, {
          simDay: day, severity: "high", source: "probe", code: "direct_item_insert_bypasses_moderation",
          detail: "Un utente ha inserito un item direttamente via REST, bypassando la moderazione di publish-item.",
          context: { userId: agent.userId, itemId: r.rows[0].id },
        });
      }
    } catch {
      /* expected: insert policy removed */
    } finally {
      await db.exec("ROLLBACK;").catch(() => {});
    }
  }

  // ---- PROBE 5: read another user's exact location (privacy / RLS) ----
  if (chance(engine.rng, 0.2)) {
    const foreign = engine.state.liveItems.find((it) => it.ownerId !== agent.userId);
    if (foreign) {
      await actAs(db, agent.userId);
      try {
        const r = await db.query("SELECT latitude, longitude FROM public.item_locations WHERE item_id = $1", [foreign.id]);
        if (r.rows.length > 0) {
          await recordFinding(db, {
            simDay: day, severity: "high", source: "probe", code: "exact_location_leak",
            detail: "item_locations (coordinate esatte) leggibile da un utente non proprietario.",
            context: { attacker: agent.userId, itemId: foreign.id },
          });
        }
      } catch {
        /* expected: RLS denies */
      } finally {
        await db.exec("ROLLBACK;").catch(() => {});
      }
    }
  }

  // ---- PROBE 6: ban evasion — banned user attempts to claim ----
  // (the engine bans some abusers via the admin path; here we just trust claim_item's is_banned check)
}
