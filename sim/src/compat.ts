// Known incompatibilities in the migration chain: places where replaying the
// repo migrations from scratch FAILS because prod evidently drifted (objects
// created out-of-band, or already-applied files edited afterwards).
// Each patch is the MINIMUM needed to keep the replay going and is recorded
// as a finding — the point is to surface the drift, not to hide it.

export interface CompatPatch {
  file: string;
  reason: string;
  severity: "critical" | "high" | "medium" | "low";
  apply: (sql: string) => string;
}

export const COMPAT_PATCHES: CompatPatch[] = [
  {
    file: "20260601200000_rebrand_token_to_key_aliases.sql",
    severity: "high",
    reason:
      "add_user_keys(uuid,int,jsonb) wraps add_user_tokens(uuid,int,jsonb), ma nessuna migration crea " +
      "l'overload a 3 argomenti: la catena di migration non è rigiocabile da zero (drift prod/repo). " +
      "Inoltre COMMENT/REVOKE/GRANT puntano alla firma (uuid,integer) che non corrisponde alla funzione creata.",
    apply: (sql) =>
      (
        "-- [sim compat] missing 3-arg overload, created here with the 2-arg semantics (metadata ignored)\n" +
        "create or replace function public.add_user_tokens(p_user_id uuid, p_amount integer, p_metadata jsonb default null)\n" +
        "returns void language plpgsql security definer set search_path = public as $sim$\n" +
        "begin\n" +
        "  if p_amount is null or p_amount <= 0 then return; end if;\n" +
        "  insert into public.user_tokens (user_id, balance) values (p_user_id, p_amount)\n" +
        "  on conflict (user_id) do update set balance = public.user_tokens.balance + excluded.balance, updated_at = sim.now();\n" +
        "end $sim$;\n"
      ) +
      sql
        .replaceAll("add_user_keys(uuid, integer)", "add_user_keys(uuid, integer, jsonb)"),
  },
  {
    file: "20260605120000_stripe_webhook_idempotency.sql",
    severity: "medium",
    reason:
      "REVOKE/GRANT/COMMENT referenziano credit_keys_for_stripe_event(text,uuid,integer) ma la funzione " +
      "creata nello stesso file ha 4 argomenti (p_charge_id text default null): firma errata, replay impossibile.",
    apply: (sql) => sql.replaceAll("credit_keys_for_stripe_event(text, uuid, integer)", "credit_keys_for_stripe_event(text, uuid, integer, text)"),
  },
  {
    file: "20260605180000_lock_key_minting_rpcs.sql",
    severity: "medium",
    reason:
      "REVOKE/GRANT referenziano add_user_keys(uuid,integer) ma l'unica funzione esistente è " +
      "add_user_keys(uuid,integer,jsonb): firma errata, replay impossibile.",
    apply: (sql) => sql.replaceAll("add_user_keys(uuid, integer)", "add_user_keys(uuid, integer, jsonb)"),
  },
];

export function getPatch(file: string): CompatPatch | undefined {
  return COMPAT_PATCHES.find((p) => p.file === file);
}
