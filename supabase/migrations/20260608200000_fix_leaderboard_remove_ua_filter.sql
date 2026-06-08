-- =====================================================================
-- Fix: remove urban_area_id filter from leaderboard
-- user_profiles.urban_area_id is never populated for most users
-- (BUG-1 in REKEY_SYSTEM_DESIGN.md), so filtering by it returns empty
-- results when any specific area is selected.
-- Fix: always show all users regardless of area assignment.
-- Area-based leaderboard can be re-implemented once user area
-- assignment is properly wired up.
-- =====================================================================

create or replace function public.get_monthly_leaderboard(
  p_urban_area_id uuid default null,
  p_month_key text default null,
  p_limit int default 50
) returns table(user_id uuid, display_name text, country text, urban_area_id uuid, points integer)
language sql stable security definer set search_path = public
as $$
  with month as (select coalesce(p_month_key, to_char(now(),'YYYY-MM')) as m)
  select
    up.user_id,
    up.display_name,
    up.country,
    up.urban_area_id,
    coalesce(sum(pe.points)::int, 0) as points
  from user_profiles up
  left join point_events pe
    on pe.user_id = up.user_id
   and pe.month_key = (select m from month)
   and pe.suspicious = false
  where up.banned_at is null
  group by up.user_id, up.display_name, up.country, up.urban_area_id
  having coalesce(sum(pe.points)::int, 0) > 0
  order by points desc,
           count(distinct pe.counterpart_id) desc,
           max(pe.created_at) desc
  limit greatest(1, least(p_limit, 200));
$$;

create or replace function public.get_user_monthly_rank(
  p_user_id uuid,
  p_urban_area_id uuid default null,
  p_month_key text default null
) returns integer
language plpgsql stable security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now(),'YYYY-MM'));
  v_my_pts int;
  v_my_cp int;
  v_my_last timestamptz;
  v_better int;
begin
  select coalesce(sum(points)::int, 0),
         count(distinct counterpart_id),
         max(created_at)
    into v_my_pts, v_my_cp, v_my_last
  from point_events
  where user_id = p_user_id and month_key = v_month and suspicious = false;

  if v_my_pts <= 0 then return null; end if;

  with totals as (
    select up.user_id,
           coalesce(sum(pe.points)::int, 0) as pts,
           count(distinct pe.counterpart_id) as cp,
           max(pe.created_at) as last_at
    from user_profiles up
    left join point_events pe
      on pe.user_id = up.user_id
     and pe.month_key = v_month
     and pe.suspicious = false
    where up.banned_at is null
    group by up.user_id
  )
  select count(*)::int into v_better
  from totals t
  where t.user_id <> p_user_id
    and (
      t.pts > v_my_pts
      or (t.pts = v_my_pts and t.cp > v_my_cp)
      or (t.pts = v_my_pts and t.cp = v_my_cp and t.last_at > v_my_last)
    );

  return v_better + 1;
end;
$$;
