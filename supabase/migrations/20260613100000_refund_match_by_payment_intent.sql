-- BUG-33 — make refund/chargeback Key revocation actually fire.
--
-- The ledger (key_credits) + revoke_keys_for_charge_event are correct, but the
-- webhook glue never passed a matching id, so revocation always returned
-- {revoked: 0}. Two independent defects in payments-webhook/index.ts:
--   A) at credit time the charge id was read as
--      session.payment_intent.charges.data[0].id — but in
--      checkout.session.completed session.payment_intent is a *string* (pi_…),
--      not an expanded object, so charge id was always NULL.
--   B) at refund time it filtered by charge.id — which is ch_… for
--      charge.refunded but dp_… (the *dispute* id) for charge.dispute.*,
--      so it never matched the stored value anyway.
--
-- Fix: match the two sides on the Stripe **payment_intent** (pi_…), which is a
-- stable string present in the checkout session AND on both the Charge and the
-- Dispute objects. We add key_credits.stripe_payment_intent, populate it at
-- credit time, and revoke by it.

-- -------------------------------------------------------
-- 1. Ledger: store the payment_intent alongside the charge id.
-- -------------------------------------------------------
alter table public.key_credits
  add column if not exists stripe_payment_intent text;

create index if not exists idx_key_credits_payment_intent
  on public.key_credits (stripe_payment_intent) where stripe_payment_intent is not null;

-- -------------------------------------------------------
-- 2. Crediting: accept the payment_intent and record it on the ledger row.
--    Replaces the (text,uuid,integer,text) overload with a 5-arg one; drop the
--    old signature so no stale overload lingers.
-- -------------------------------------------------------
drop function if exists public.credit_keys_for_stripe_event(text, uuid, integer, text);

create or replace function public.credit_keys_for_stripe_event(
  p_event_id        text,
  p_user_id         uuid,
  p_amount          integer,
  p_charge_id       text default null,
  p_payment_intent  text default null
) returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer;
begin
  insert into public.stripe_processed_events(event_id, type)
  values (p_event_id, 'checkout.session.completed')
  on conflict (event_id) do nothing;
  get diagnostics v_inserted = row_count;

  if v_inserted = 0 then
    return false; -- duplicate delivery → already credited, skip
  end if;

  -- Credit the balance (atomic upsert; same semantics as add_user_tokens).
  insert into public.user_tokens (user_id, balance)
  values (p_user_id, p_amount)
  on conflict (user_id)
  do update set balance = user_tokens.balance + excluded.balance,
                updated_at = now();

  -- Record the ledger row so a later refund/chargeback can revoke exactly these.
  insert into public.key_credits (user_id, amount, stripe_charge_id, stripe_payment_intent, stripe_event_id)
  values (p_user_id, p_amount, p_charge_id, p_payment_intent, p_event_id)
  on conflict do nothing;

  return true;
end;
$$;
revoke execute on function public.credit_keys_for_stripe_event(text, uuid, integer, text, text)
  from public, anon, authenticated;
grant execute on function public.credit_keys_for_stripe_event(text, uuid, integer, text, text)
  to service_role;

-- -------------------------------------------------------
-- 3. Revocation: match by payment_intent instead of charge id. Same (text, text)
--    arity, but the first parameter is renamed (charge id → payment_intent), which
--    CREATE OR REPLACE cannot do — drop first, then recreate + re-grant.
-- -------------------------------------------------------
drop function if exists public.revoke_keys_for_charge_event(text, text);

create or replace function public.revoke_keys_for_charge_event(
  p_payment_intent  text,
  p_stripe_event_id text
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user_id uuid;
  v_amount  integer;
begin
  select user_id, coalesce(sum(amount), 0)::integer
    into v_user_id, v_amount
  from public.key_credits
  where stripe_payment_intent = p_payment_intent
    and revoked_at is null
  group by user_id
  limit 1;

  if v_user_id is null then
    return jsonb_build_object('revoked', 0, 'reason', 'no_keys_found_for_payment_intent');
  end if;

  update public.user_tokens
     set balance = greatest(0, balance - v_amount),
         updated_at = now()
   where user_id = v_user_id;

  update public.key_credits
     set revoked_at = now(),
         revoked_event_id = p_stripe_event_id
   where stripe_payment_intent = p_payment_intent
     and revoked_at is null;

  return jsonb_build_object(
    'revoked', v_amount,
    'user_id', v_user_id,
    'payment_intent', p_payment_intent
  );
end;
$$;
revoke execute on function public.revoke_keys_for_charge_event(text, text) from public, anon, authenticated;
grant execute on function public.revoke_keys_for_charge_event(text, text) to service_role;
