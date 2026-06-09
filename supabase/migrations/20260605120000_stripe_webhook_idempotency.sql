-- BUG-1 fix: make the Stripe payments webhook idempotent.
-- Stripe delivers events at-least-once, so checkout.session.completed can arrive
-- more than once. add_user_tokens is atomic but NOT idempotent, so a duplicate
-- delivery would double-credit keys. We dedupe by Stripe event id and credit
-- keys in the SAME transaction, so retries are safe and a failed credit rolls
-- back the dedup marker (letting Stripe retry without losing the credit).

create table if not exists public.stripe_processed_events (
  event_id     text primary key,
  type         text,
  processed_at timestamptz not null default now()
);

alter table public.stripe_processed_events enable row level security;
-- No policies on purpose: only the service_role (which bypasses RLS, used by the
-- edge function) may read/write this table. anon/authenticated get no access.

-- Atomically mark a checkout event processed AND credit keys.
-- Returns true if it credited (first time), false if the event was already seen.
create or replace function public.credit_keys_for_stripe_event(
  p_event_id text,
  p_user_id  uuid,
  p_amount   integer,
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

  -- Call add_user_keys with charge_id in metadata for refund tracking
  if p_charge_id is not null then
    perform public.add_user_keys(p_user_id, p_amount, jsonb_build_object('stripe_charge_id', p_charge_id));
  else
    perform public.add_user_keys(p_user_id, p_amount);
  end if;
  return true;
end;
$$;

revoke execute on function public.credit_keys_for_stripe_event(text, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.credit_keys_for_stripe_event(text, uuid, integer)
  to service_role;

comment on function public.credit_keys_for_stripe_event(text, uuid, integer) is
  'Idempotent key crediting for Stripe checkout.session.completed: dedups by event id and credits in one transaction.';
