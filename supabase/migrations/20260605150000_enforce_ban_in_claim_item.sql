-- BUG-13: claim_item is SECURITY DEFINER, so it BYPASSES the RLS "NOT is_banned"
-- check that gates claim INSERTs. A banned user could therefore still claim items
-- via the RPC (publish/messages are direct inserts and stay blocked by RLS).
-- Add an explicit ban check inside claim_item.

create or replace function public.claim_item(p_item_id uuid, p_claimer_id uuid)
 returns uuid
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_balance integer;
  v_claim_id uuid;
  v_owner_id uuid;
  v_existing_pending uuid;
  v_existing_user_claim uuid;
  v_item_status text;
  v_is_subscriber boolean;
  v_last_unlock timestamptz;
begin
  if auth.uid() is null or auth.uid() is distinct from p_claimer_id then
    raise exception 'unauthorized';
  end if;

  -- Banned users cannot claim (RLS ban check is bypassed by SECURITY DEFINER).
  if public.is_banned(p_claimer_id) then
    raise exception 'banned';
  end if;

  select user_id, status into v_owner_id, v_item_status from items where id = p_item_id;
  if v_owner_id is null then
    raise exception 'item_not_found';
  end if;
  if v_owner_id = p_claimer_id then
    raise exception 'cannot_claim_own_item';
  end if;

  select id into v_existing_user_claim
  from claims
  where item_id = p_item_id and claimer_id = p_claimer_id and status = 'pending'
  limit 1;
  if v_existing_user_claim is not null then
    raise exception 'already_claimed_by_user';
  end if;

  -- Item must be available with no pending claim (no queue anymore).
  select id into v_existing_pending from claims
  where item_id = p_item_id and status = 'pending' limit 1;

  if v_item_status <> 'available' or v_existing_pending is not null then
    if v_item_status not in ('available', 'in_negotiation') then
      raise exception 'item_not_available';
    end if;
    raise exception 'item_already_claimed';
  end if;

  v_is_subscriber := public.has_active_subscription(p_claimer_id, 'sandbox')
                  or public.has_active_subscription(p_claimer_id, 'live');

  if v_is_subscriber then
    select premium_last_unlock_at into v_last_unlock
    from user_profiles where user_id = p_claimer_id;
    if v_last_unlock is not null
       and (v_last_unlock at time zone 'Europe/Rome')::date
         = (now() at time zone 'Europe/Rome')::date then
      raise exception 'premium_daily_limit_reached';
    end if;
  else
    select balance into v_balance from user_tokens where user_id = p_claimer_id for update;
    if v_balance is null or v_balance < 1 then
      raise exception 'insufficient_tokens';
    end if;
    update user_tokens set balance = balance - 1, updated_at = now() where user_id = p_claimer_id;
  end if;

  insert into claims (item_id, claimer_id, status)
  values (p_item_id, p_claimer_id, 'pending')
  returning id into v_claim_id;

  update items set status = 'in_negotiation', updated_at = now() where id = p_item_id;

  if v_is_subscriber then
    update user_profiles set premium_last_unlock_at = now(), updated_at = now()
      where user_id = p_claimer_id;
  end if;

  return v_claim_id;
end;
$function$;
