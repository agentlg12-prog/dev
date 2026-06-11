-- Refund / chargeback revocation — make it actually work.
--
-- The original handler (20260612000004_refund_handler.sql) was non-functional:
-- it queried `user_tokens.amount`, `user_tokens.stripe_event_id` and
-- `user_tokens.metadata`, none of which exist — user_tokens is a per-user
-- BALANCE table (id, user_id, balance, created_at, updated_at). It also tried to
-- log the revocation into `key_burns`, a view over token_burns that has neither
-- `reason` nor `metadata` and requires a NOT NULL `month_key` (and which feeds the
-- premium reward pool — a refund must NOT be recorded there). So a chargeback
-- could never revoke keys (it errored with `column "amount" does not exist`).
--
-- Fix: a dedicated per-credit ledger (`key_credits`) recording how many keys each
-- Stripe charge granted, populated at credit time and read back at refund time.
-- Found by the simulator (sim/) — see docs/TODO.md §13.

-- -------------------------------------------------------
-- 1. The ledger: one row per Stripe key credit
-- -------------------------------------------------------
create table if not exists public.key_credits (
  id               bigserial primary key,
  user_id          uuid not null,
  amount           integer not null,
  stripe_charge_id text,
  stripe_event_id  text,
  revoked_at       timestamptz,
  revoked_event_id text,
  created_at       timestamptz not null default now()
);

create index if not exists idx_key_credits_charge
  on public.key_credits (stripe_charge_id) where stripe_charge_id is not null;
-- One credit per Stripe checkout event (defense-in-depth against double credit;
-- the dedup in credit_keys_for_stripe_event already guards this).
create unique index if not exists uq_key_credits_event
  on public.key_credits (stripe_event_id) where stripe_event_id is not null;

alter table public.key_credits enable row level security;

-- Users may read their own credit history; only the service role writes
-- (via the SECURITY DEFINER functions below). No INSERT/UPDATE/DELETE policy.
drop policy if exists "users read own key_credits" on public.key_credits;
create policy "users read own key_credits" on public.key_credits
  for select to authenticated
  using (user_id = auth.uid());

-- -------------------------------------------------------
-- 2. Crediting: record the ledger row in the SAME idempotent transaction.
--    Keeps the existing dedup-by-event-id contract. The balance upsert is
--    inlined (identical semantics to add_user_tokens) rather than calling the
--    RPC: prod carries both a 2-arg and an out-of-band 3-arg-with-default
--    add_user_tokens overload, so a bare 2-arg call is ambiguous. Inlining
--    sidesteps that and keeps this function self-contained.
-- -------------------------------------------------------
create or replace function public.credit_keys_for_stripe_event(
  p_event_id  text,
  p_user_id   uuid,
  p_amount    integer,
  p_charge_id text default null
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
  insert into public.key_credits (user_id, amount, stripe_charge_id, stripe_event_id)
  values (p_user_id, p_amount, p_charge_id, p_event_id)
  on conflict do nothing;

  return true;
end;
$$;
revoke execute on function public.credit_keys_for_stripe_event(text, uuid, integer, text)
  from public, anon, authenticated;
grant execute on function public.credit_keys_for_stripe_event(text, uuid, integer, text)
  to service_role;

-- -------------------------------------------------------
-- 3. Revocation: read the ledger, decrement the balance, mark revoked.
--    Idempotent — a second event for the same charge (e.g. dispute.created then
--    dispute.closed) finds no un-revoked rows and revokes nothing. The balance is
--    clamped at 0 (the user may already have spent the keys; we don't go negative
--    and do not touch token_burns / the reward pool).
-- -------------------------------------------------------
create or replace function public.revoke_keys_for_charge_event(
  p_charge_id       text,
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
  where stripe_charge_id = p_charge_id
    and revoked_at is null
  group by user_id
  limit 1;

  if v_user_id is null then
    return jsonb_build_object('revoked', 0, 'reason', 'no_keys_found_for_charge');
  end if;

  update public.user_tokens
     set balance = greatest(0, balance - v_amount),
         updated_at = now()
   where user_id = v_user_id;

  update public.key_credits
     set revoked_at = now(),
         revoked_event_id = p_stripe_event_id
   where stripe_charge_id = p_charge_id
     and revoked_at is null;

  return jsonb_build_object(
    'revoked', v_amount,
    'user_id', v_user_id,
    'charge_id', p_charge_id
  );
end;
$$;
revoke execute on function public.revoke_keys_for_charge_event(text, text) from public, anon, authenticated;
grant execute on function public.revoke_keys_for_charge_event(text, text) to service_role;
