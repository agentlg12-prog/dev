-- Refund/dispute handler for premium keys
-- When a chargeback/dispute occurs via Stripe, we need to revoke the keys
-- that were credited for that payment.

create or replace function public.revoke_keys_for_charge_event(
  p_charge_id text,
  p_stripe_event_id text
)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  v_user_id uuid;
  v_key_amount integer;
  v_original_event text;
  v_result jsonb;
begin
  -- Find the original charge_id from the checkout that credited keys
  select kmv.stripe_event_id, kmv.user_id, kmv.amount
    into v_original_event, v_user_id, v_key_amount
  from (
    select user_id, amount, stripe_event_id
    from public.user_tokens
    where metadata->>'stripe_charge_id' = p_charge_id
    order by created_at desc
    limit 1
  ) kmv;

  if v_user_id is null then
    return jsonb_build_object('revoked', 0, 'reason', 'no_keys_found_for_charge');
  end if;

  -- Delete the credited keys and log the revocation
  delete from public.user_tokens
   where user_id = v_user_id
     and metadata->>'stripe_charge_id' = p_charge_id;

  insert into public.key_burns (user_id, amount, reason, metadata)
  values (v_user_id, v_key_amount, 'refund/dispute', jsonb_build_object(
    'stripe_event_id', p_stripe_event_id,
    'charge_id', p_charge_id,
    'original_event_id', v_original_event
  ));

  return jsonb_build_object(
    'revoked', v_key_amount,
    'user_id', v_user_id,
    'charge_id', p_charge_id
  );
end;
$$;
revoke execute on function public.revoke_keys_for_charge_event(text, text) from public, anon, authenticated;