create or replace function public.get_user_leaderboard_rank(
  p_user_id uuid,
  p_country text default null
) returns integer
language sql
stable
security definer
set search_path = public
as $$
  with me as (
    select points, created_at, country
    from user_profiles
    where user_id = p_user_id
      and banned_at is null
      and points > 0
  )
  select case
    when (select points from me) is null then null
    else 1 + (
      select count(*)::int
      from user_profiles up, me
      where up.banned_at is null
        and up.points > 0
        and (p_country is null or p_country = 'all' or up.country = p_country)
        and (
          up.points > me.points
          or (up.points = me.points and up.created_at < me.created_at)
        )
    )
  end;
$$;