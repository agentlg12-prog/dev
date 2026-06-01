-- =====================================================================
-- ROLLBACK del redesign ReToken (migration 20260601090000..090400)
-- =====================================================================
-- ATTENZIONE: questo file NON sta in supabase/migrations/ apposta, cosi' non
-- viene applicato in automatico. Eseguirlo MANUALMENTE solo per annullare il
-- redesign e tornare allo stato della migration 20260525142608 / 20260427205927.
--
--   psql "$DATABASE_URL" -f supabase/rollback/20260601_revert_redesign.sql
--
-- Ripristina le definizioni precedenti delle funzioni, rimuove i cron e le
-- nuove strutture (zones, token_burns, colonne urban_areas, helper geo).
-- NB: i dati gia' scritti in point_events / monthly_winners NON vengono toccati.

begin;

-- ---------------------------------------------------------------------
-- 1. Annulla i cron job aggiunti
-- ---------------------------------------------------------------------
do $$ begin perform cron.unschedule('recompute-clusters'); exception when others then null; end $$;
do $$ begin perform cron.unschedule('finalize-monthly-winners'); exception when others then null; end $$;

-- ---------------------------------------------------------------------
-- 2. Ripristina recompute_urban_area_autonomy (versione no-op originale)
--    PRIMA di droppare recompute_clusters (che oggi viene da lei richiamata)
-- ---------------------------------------------------------------------
create or replace function public.recompute_urban_area_autonomy()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update urban_areas ua
  set is_autonomous = sub.active_users >= 50
  from (
    select urban_area_id, count(distinct user_id) as active_users
    from point_events
    where created_at > now() - interval '30 days'
      and points > 0
    group by urban_area_id
  ) sub
  where sub.urban_area_id = ua.id
    and ua.parent_id is not null;
end;
$$;

-- ---------------------------------------------------------------------
-- 3. Ripristina confirm_pickup (con +100 legacy, senza ledger)
-- ---------------------------------------------------------------------
create or replace function public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
 returns void
 language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
begin
  select * into v_claim from claims where id = p_claim_id and status = 'pending';
  if v_claim.id is null then raise exception 'claim_not_found'; end if;
  if p_user_id != v_claim.claimer_id then raise exception 'unauthorized'; end if;

  select user_id into v_owner_id from items where id = v_claim.item_id;

  update claims set status = 'completed', updated_at = now() where id = p_claim_id;
  update items set status = 'claimed', updated_at = now() where id = v_claim.item_id;

  update claims
     set status = 'cancelled', cancellation_reason = 'queue_clear', updated_at = now()
   where item_id = v_claim.item_id and status = 'queued';

  insert into user_profiles (user_id, points)
  values (v_owner_id, 100)
  on conflict (user_id)
  do update set points = user_profiles.points + 100, updated_at = now();
end;
$function$;

-- ---------------------------------------------------------------------
-- 4. Ripristina award_points (cooldown 7g + cap 3/giorno)
-- ---------------------------------------------------------------------
create or replace function public.award_points(
  p_user_id uuid, p_kind text, p_points integer,
  p_claim_id uuid default null, p_counterpart_id uuid default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_recent_pair int;
  v_today_count int;
  v_month text := to_char(now(), 'YYYY-MM');
begin
  if p_user_id is null or p_points = 0 then return; end if;
  if p_points > 0 then
    if p_counterpart_id is not null then
      select count(*) into v_recent_pair from point_events
      where user_id = p_user_id and counterpart_id = p_counterpart_id
        and points > 0 and created_at > now() - interval '7 days';
      if v_recent_pair > 0 then return; end if;
    end if;
    select count(*) into v_today_count from point_events
    where user_id = p_user_id and points > 0 and created_at::date = current_date;
    if v_today_count >= 3 then return; end if;
  end if;

  insert into point_events (user_id, counterpart_id, claim_id, kind, points, month_key)
  values (p_user_id, p_counterpart_id, p_claim_id, p_kind, p_points, v_month);

  insert into user_profiles (user_id, points)
  values (p_user_id, greatest(0, p_points))
  on conflict (user_id) do update
    set points = greatest(0, user_profiles.points + p_points), updated_at = now();
end;
$$;

-- ---------------------------------------------------------------------
-- 5. Ripristina handle_claim_points (+10/+15/+10/-10)
-- ---------------------------------------------------------------------
create or replace function public.handle_claim_points()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_owner uuid;
  v_first_exchange boolean;
begin
  if (TG_OP = 'UPDATE') and OLD.status is distinct from NEW.status then
    select user_id into v_owner from items where id = NEW.item_id;
    if NEW.status = 'completed' then
      select not exists (
        select 1 from point_events
        where ((user_id = v_owner and counterpart_id = NEW.claimer_id)
            or (user_id = NEW.claimer_id and counterpart_id = v_owner))
          and points > 0
      ) into v_first_exchange;
      perform public.award_points(v_owner, 'pickup_completed', 10, NEW.id, NEW.claimer_id);
      perform public.award_points(NEW.claimer_id, 'claim_completed', 15, NEW.id, v_owner);
      if v_first_exchange then
        perform public.award_points(v_owner, 'first_exchange_bonus', 10, NEW.id, NEW.claimer_id);
        perform public.award_points(NEW.claimer_id, 'first_exchange_bonus', 10, NEW.id, v_owner);
      end if;
    elsif NEW.status = 'cancelled' and NEW.cancellation_reason = 'owner_no_response' then
      perform public.award_points(v_owner, 'penalty_no_response', -10, NEW.id, NEW.claimer_id);
    end if;
  end if;
  return NEW;
end;
$$;

-- ---------------------------------------------------------------------
-- 6. Ripristina get_monthly_leaderboard / get_user_monthly_rank (tie-break per eta)
-- ---------------------------------------------------------------------
create or replace function public.get_monthly_leaderboard(
  p_urban_area_id uuid default null, p_month_key text default null, p_limit int default 50
) returns table(user_id uuid, display_name text, country text, urban_area_id uuid, points integer)
language sql stable security definer set search_path = public
as $$
  with month as (select coalesce(p_month_key, to_char(now(),'YYYY-MM')) as m)
  select up.user_id, up.display_name, up.country, up.urban_area_id,
         coalesce(sum(pe.points)::int, 0) as points
  from user_profiles up
  left join point_events pe
    on pe.user_id = up.user_id and pe.month_key = (select m from month) and pe.suspicious = false
  where up.banned_at is null and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
  group by up.user_id, up.display_name, up.country, up.urban_area_id, up.created_at
  having coalesce(sum(pe.points)::int, 0) > 0
  order by points desc, up.created_at asc
  limit greatest(1, least(p_limit, 200));
$$;

create or replace function public.get_user_monthly_rank(
  p_user_id uuid, p_urban_area_id uuid default null, p_month_key text default null
) returns integer
language plpgsql stable security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now(),'YYYY-MM'));
  v_my int; v_better int;
begin
  select coalesce(sum(points)::int, 0) into v_my
  from point_events where user_id = p_user_id and month_key = v_month and suspicious = false;
  if v_my <= 0 then return null; end if;
  with totals as (
    select up.user_id, up.created_at, coalesce(sum(pe.points)::int, 0) as pts
    from user_profiles up
    left join point_events pe
      on pe.user_id = up.user_id and pe.month_key = v_month and pe.suspicious = false
    where up.banned_at is null and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
    group by up.user_id, up.created_at
  )
  select count(*)::int into v_better
  from totals t, (select created_at from user_profiles where user_id = p_user_id) me
  where t.pts > v_my or (t.pts = v_my and t.created_at < me.created_at and t.user_id <> p_user_id);
  return v_better + 1;
end;
$$;

-- ---------------------------------------------------------------------
-- 7. Ripristina finalize_monthly_winners (20/10/5 fisso)
-- ---------------------------------------------------------------------
create or replace function public.finalize_monthly_winners(p_month_key text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now() - interval '1 day','YYYY-MM'));
  v_count int := 0; r record; v_tokens int;
begin
  if exists (select 1 from monthly_winners where month_key = v_month) then return 0; end if;
  for r in
    select ua.id as urban_area_id, lb.user_id, lb.points,
           row_number() over (partition by ua.id order by lb.points desc) as rnk
    from urban_areas ua
    join lateral (select * from public.get_monthly_leaderboard(ua.id, v_month, 3)) lb on true
  loop
    if r.rnk > 3 then continue; end if;
    v_tokens := case r.rnk when 1 then 20 when 2 then 10 when 3 then 5 else 0 end;
    insert into monthly_winners (month_key, urban_area_id, rank, user_id, points, tokens_awarded)
    values (v_month, r.urban_area_id, r.rnk, r.user_id, r.points, v_tokens);
    insert into user_tokens (user_id, balance) values (r.user_id, v_tokens)
    on conflict (user_id) do update set balance = user_tokens.balance + v_tokens, updated_at = now();
    insert into notifications (user_id, type, content, link)
    values (r.user_id, 'monthly_winner',
      'Congratulazioni! Hai vinto la classifica mensile (' || r.rnk || '° posto) e ricevi ' || v_tokens || ' token.',
      '/leaderboard');
    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------
-- 8. Rimuovi le nuove funzioni e strutture
-- ---------------------------------------------------------------------
drop function if exists public.recompute_clusters();
drop function if exists public.reliability_mult(uuid);
drop function if exists public.geo_cell(double precision, double precision);
drop function if exists public.geo_cell_lat(text);
drop function if exists public.geo_cell_lng(text);
drop function if exists public.km_distance(double precision, double precision, double precision, double precision);

drop table if exists public.token_burns;
drop table if exists public.zones;

alter table public.urban_areas
  drop column if exists status,
  drop column if exists seed_cell,
  drop column if exists activity_score,
  drop column if exists active_users,
  drop column if exists last_clustered_at;

commit;
