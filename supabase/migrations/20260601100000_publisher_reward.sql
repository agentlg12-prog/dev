-- =====================================================================
-- Publisher milestone reward: 1 token every 3 successful pickups as item owner
-- =====================================================================
-- Incentivizes publishing. Anti-inflation math:
--   - For every 3 non-premium pickups: 3 tokens burned, 1 returned → 33%
--   - Monthly leaderboard reward: floor(0.5 * burned) → up to 50%
--   - Combined worst case: 33% + 50% = 83% < 100% → system stays deflationary.
-- Premium-only pickups (0 tokens burned) are a minor controlled leak.

-- 1. RPC for frontend progress indicator (how many completed pickups as publisher)
create or replace function public.get_publisher_completed_count(p_user_id uuid)
returns integer
language sql stable security definer set search_path = public
as $$
  select coalesce(count(*)::int, 0)
  from claims c
  join items i on i.id = c.item_id
  where i.user_id = p_user_id
    and c.status = 'completed';
$$;

grant execute on function public.get_publisher_completed_count(uuid) to authenticated;

-- 2. Updated confirm_pickup with publisher milestone reward
create or replace function public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
  v_lat double precision;
  v_lng double precision;
  v_is_subscriber boolean;
  v_area uuid;
  v_owner_completed bigint;
begin
  select * into v_claim from claims where id = p_claim_id and status = 'pending';
  if v_claim.id is null then
    raise exception 'claim_not_found';
  end if;

  if p_user_id != v_claim.claimer_id then
    raise exception 'unauthorized';
  end if;

  select user_id, latitude, longitude into v_owner_id, v_lat, v_lng
  from items where id = v_claim.item_id;

  -- chiusura scambio (fa scattare trg_claim_points -> punteggio di qualita)
  update claims set status = 'completed', updated_at = now() where id = p_claim_id;
  update items  set status = 'claimed',  updated_at = now() where id = v_claim.item_id;

  -- annulla eventuali claim in coda
  update claims
     set status = 'cancelled',
         cancellation_reason = 'queue_clear',
         updated_at = now()
   where item_id = v_claim.item_id and status = 'queued';

  -- registra il token bruciato (solo se il claimer NON e' premium)
  v_is_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                  or public.has_active_subscription(v_claim.claimer_id, 'live');
  if not v_is_subscriber then
    select urban_area_id into v_area from zones where cell = public.geo_cell(v_lat, v_lng);
    if v_area is null then
      select urban_area_id into v_area from user_profiles where user_id = v_claim.claimer_id;
    end if;

    insert into token_burns (month_key, urban_area_id, user_id, claim_id, amount)
    values (to_char(now(),'YYYY-MM'), v_area, v_claim.claimer_id, p_claim_id, 1);
  end if;

  -- Publisher milestone reward: 1 token every 3 completed pickups as owner
  -- (count includes the pickup just completed above)
  select count(*) into v_owner_completed
  from claims c
  join items i on i.id = c.item_id
  where i.user_id = v_owner_id
    and c.status = 'completed';

  if v_owner_completed > 0 and v_owner_completed % 3 = 0 then
    insert into user_tokens (user_id, balance)
    values (v_owner_id, 1)
    on conflict (user_id) do update
      set balance = user_tokens.balance + 1, updated_at = now();

    insert into notifications (user_id, type, content, link)
    values (v_owner_id, 'publisher_reward',
      '3 ritiri completati sui tuoi oggetti — hai guadagnato 1 Token!',
      '/profile');
  end if;
end;
$function$;
