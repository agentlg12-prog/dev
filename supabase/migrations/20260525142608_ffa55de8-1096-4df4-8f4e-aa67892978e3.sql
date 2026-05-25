
create table public.urban_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text not null,
  lat double precision,
  lng double precision,
  is_autonomous boolean not null default true,
  parent_id uuid references public.urban_areas(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index urban_areas_name_country_idx on public.urban_areas(lower(name), lower(country));

create table public.urban_area_aliases (
  id uuid primary key default gen_random_uuid(),
  alias text not null,
  country text not null,
  urban_area_id uuid not null references public.urban_areas(id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index urban_area_aliases_unique on public.urban_area_aliases(lower(alias), lower(country));

alter table public.user_profiles
  add column urban_area_id uuid references public.urban_areas(id) on delete set null;
create index user_profiles_urban_area_idx on public.user_profiles(urban_area_id);

create table public.point_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  counterpart_id uuid,
  claim_id uuid,
  kind text not null,
  points integer not null,
  month_key text not null,
  suspicious boolean not null default false,
  created_at timestamptz not null default now()
);
create index point_events_user_month_idx on public.point_events(user_id, month_key);
create index point_events_pair_idx on public.point_events(user_id, counterpart_id, created_at desc);

create table public.monthly_winners (
  id uuid primary key default gen_random_uuid(),
  month_key text not null,
  urban_area_id uuid not null references public.urban_areas(id) on delete cascade,
  rank integer not null,
  user_id uuid not null,
  points integer not null,
  tokens_awarded integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index monthly_winners_unique on public.monthly_winners(month_key, urban_area_id, rank);

alter table public.urban_areas enable row level security;
alter table public.urban_area_aliases enable row level security;
alter table public.point_events enable row level security;
alter table public.monthly_winners enable row level security;

create policy "Anyone can view urban areas" on public.urban_areas for select using (true);
create policy "Anyone can view aliases" on public.urban_area_aliases for select using (true);
create policy "Anyone can view point events" on public.point_events for select using (true);
create policy "Anyone can view monthly winners" on public.monthly_winners for select using (true);

create trigger urban_areas_set_updated_at
  before update on public.urban_areas
  for each row execute function public.update_updated_at_column();

insert into public.urban_areas (name, country, lat, lng, is_autonomous) values
  ('Milano Urban Area','Italy',45.4642,9.1900,true),
  ('Roma Urban Area','Italy',41.9028,12.4964,true),
  ('Napoli Urban Area','Italy',40.8518,14.2681,true),
  ('Torino Urban Area','Italy',45.0703,7.6869,true),
  ('Palermo Urban Area','Italy',38.1157,13.3615,true),
  ('Genova Urban Area','Italy',44.4056,8.9463,true),
  ('Bologna Urban Area','Italy',44.4949,11.3426,true),
  ('Firenze Urban Area','Italy',43.7696,11.2558,true),
  ('Bari Urban Area','Italy',41.1171,16.8719,true),
  ('Catania Urban Area','Italy',37.5079,15.0830,true),
  ('Venezia Urban Area','Italy',45.4408,12.3155,true),
  ('Verona Urban Area','Italy',45.4384,10.9916,true),
  ('Padova Urban Area','Italy',45.4064,11.8768,true),
  ('Trieste Urban Area','Italy',45.6495,13.7768,true),
  ('Ravenna Urban Area','Italy',44.4184,12.2035,true),
  ('Viterbo Urban Area','Italy',42.4175,12.1067,true),
  ('Perugia Urban Area','Italy',43.1107,12.3908,true),
  ('Ancona Urban Area','Italy',43.6158,13.5189,true),
  ('Cagliari Urban Area','Italy',39.2238,9.1217,true),
  ('Brescia Urban Area','Italy',45.5416,10.2118,true);

insert into public.urban_area_aliases (alias, country, urban_area_id)
select c.alias, 'Italy', ua.id
from (values
  ('milano','Milano Urban Area'),('roma','Roma Urban Area'),('napoli','Napoli Urban Area'),
  ('torino','Torino Urban Area'),('palermo','Palermo Urban Area'),('genova','Genova Urban Area'),
  ('bologna','Bologna Urban Area'),('firenze','Firenze Urban Area'),('bari','Bari Urban Area'),
  ('catania','Catania Urban Area'),('venezia','Venezia Urban Area'),('verona','Verona Urban Area'),
  ('padova','Padova Urban Area'),('trieste','Trieste Urban Area'),('ravenna','Ravenna Urban Area'),
  ('viterbo','Viterbo Urban Area'),('perugia','Perugia Urban Area'),('ancona','Ancona Urban Area'),
  ('cagliari','Cagliari Urban Area'),('brescia','Brescia Urban Area')
) c(alias, ua_name)
join public.urban_areas ua on ua.name = c.ua_name and ua.country = 'Italy';

create or replace function public.resolve_urban_area(
  p_city text,
  p_country text default 'Italy',
  p_lat double precision default null,
  p_lng double precision default null
) returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  v_id uuid;
  v_country text := coalesce(p_country, 'Italy');
begin
  if p_city is not null and length(trim(p_city)) > 0 then
    select urban_area_id into v_id
    from urban_area_aliases
    where lower(alias) = lower(trim(p_city))
      and lower(country) = lower(v_country)
    limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  if p_lat is not null and p_lng is not null then
    select id into v_id
    from urban_areas
    where is_autonomous = true
      and lat is not null and lng is not null
      and 6371 * acos(
            least(1.0, greatest(-1.0,
              cos(radians(p_lat)) * cos(radians(lat)) *
              cos(radians(lng) - radians(p_lng)) +
              sin(radians(p_lat)) * sin(radians(lat))
            ))
          ) <= 40
    order by 6371 * acos(
            least(1.0, greatest(-1.0,
              cos(radians(p_lat)) * cos(radians(lat)) *
              cos(radians(lng) - radians(p_lng)) +
              sin(radians(p_lat)) * sin(radians(lat))
            ))
          ) asc
    limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  return null;
end;
$$;

create or replace function public.award_points(
  p_user_id uuid,
  p_kind text,
  p_points integer,
  p_claim_id uuid default null,
  p_counterpart_id uuid default null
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
      select count(*) into v_recent_pair
      from point_events
      where user_id = p_user_id
        and counterpart_id = p_counterpart_id
        and points > 0
        and created_at > now() - interval '7 days';
      if v_recent_pair > 0 then return; end if;
    end if;

    select count(*) into v_today_count
    from point_events
    where user_id = p_user_id
      and points > 0
      and created_at::date = current_date;
    if v_today_count >= 3 then return; end if;
  end if;

  insert into point_events (user_id, counterpart_id, claim_id, kind, points, month_key)
  values (p_user_id, p_counterpart_id, p_claim_id, p_kind, p_points, v_month);

  insert into user_profiles (user_id, points)
  values (p_user_id, greatest(0, p_points))
  on conflict (user_id) do update
    set points = greatest(0, user_profiles.points + p_points),
        updated_at = now();
end;
$$;

drop trigger if exists award_points_on_item_publish_trigger on public.items;
drop trigger if exists trg_award_points_on_item_publish on public.items;
drop function if exists public.award_points_on_item_publish() cascade;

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

drop trigger if exists trg_claim_points on public.claims;
create trigger trg_claim_points
  after update on public.claims
  for each row execute function public.handle_claim_points();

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
    and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
  group by up.user_id, up.display_name, up.country, up.urban_area_id, up.created_at
  having coalesce(sum(pe.points)::int, 0) > 0
  order by points desc, up.created_at asc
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
  v_my int;
  v_better int;
begin
  select coalesce(sum(points)::int, 0) into v_my
  from point_events
  where user_id = p_user_id and month_key = v_month and suspicious = false;
  if v_my <= 0 then return null; end if;

  with totals as (
    select up.user_id, up.created_at,
           coalesce(sum(pe.points)::int, 0) as pts
    from user_profiles up
    left join point_events pe
      on pe.user_id = up.user_id
     and pe.month_key = v_month
     and pe.suspicious = false
    where up.banned_at is null
      and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
    group by up.user_id, up.created_at
  )
  select count(*)::int into v_better
  from totals t, (select created_at from user_profiles where user_id = p_user_id) me
  where t.pts > v_my
     or (t.pts = v_my and t.created_at < me.created_at and t.user_id <> p_user_id);

  return v_better + 1;
end;
$$;

create or replace function public.finalize_monthly_winners(p_month_key text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now() - interval '1 day','YYYY-MM'));
  v_count int := 0;
  r record;
  v_tokens int;
begin
  if exists (select 1 from monthly_winners where month_key = v_month) then
    return 0;
  end if;

  for r in
    select ua.id as urban_area_id, lb.user_id, lb.points,
           row_number() over (partition by ua.id order by lb.points desc) as rnk
    from urban_areas ua
    join lateral (
      select * from public.get_monthly_leaderboard(ua.id, v_month, 3)
    ) lb on true
  loop
    if r.rnk > 3 then continue; end if;
    v_tokens := case r.rnk when 1 then 20 when 2 then 10 when 3 then 5 else 0 end;

    insert into monthly_winners (month_key, urban_area_id, rank, user_id, points, tokens_awarded)
    values (v_month, r.urban_area_id, r.rnk, r.user_id, r.points, v_tokens);

    insert into user_tokens (user_id, balance)
    values (r.user_id, v_tokens)
    on conflict (user_id) do update
      set balance = user_tokens.balance + v_tokens, updated_at = now();

    insert into notifications (user_id, type, content, link)
    values (r.user_id, 'monthly_winner',
      'Congratulazioni! Hai vinto la classifica mensile (' || r.rnk || '° posto) e ricevi ' || v_tokens || ' token.',
      '/leaderboard');

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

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

update public.user_profiles set points = 0, updated_at = now() where points <> 0;
