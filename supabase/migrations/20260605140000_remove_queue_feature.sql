-- Remove the "queue" (mettersi in coda) feature.
-- Only claim_item needs a behavior change: it must no longer create 'queued'
-- claims when an item is already taken — everyone (incl. Premium subscribers)
-- now gets 'item_already_claimed'. The queue-handling branches in cancel_claim,
-- confirm_pickup and expire_pending_claims become no-ops (they only touch
-- status='queued' rows, of which there will be none), so they're left as-is.
-- promote_next_claim/get_queue_position remain but are now unused.

-- 1. Cancel any existing queued claims (queue claims were premium-only and free,
--    so no key refund needed).
update public.claims
   set status = 'cancelled',
       cancellation_reason = 'queue_feature_removed',
       updated_at = now()
 where status = 'queued';

-- 2. Redefine claim_item without the queue path.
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
