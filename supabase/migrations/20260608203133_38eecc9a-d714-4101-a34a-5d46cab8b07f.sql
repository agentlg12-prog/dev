
-- 1) get_my_premium_last_unlock
create or replace function public.get_my_premium_last_unlock()
 returns timestamptz
 language sql
 stable
 security definer
 set search_path to 'public'
as $$
  select premium_last_unlock_at from public.user_profiles where user_id = auth.uid();
$$;
revoke all on function public.get_my_premium_last_unlock() from public, anon;
grant execute on function public.get_my_premium_last_unlock() to authenticated;

-- 2) register_device_token
create or replace function public.register_device_token(p_token text, p_platform text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'unauthorized'; end if;
  if p_token is null or length(p_token) = 0 then raise exception 'invalid_token'; end if;
  if p_platform not in ('ios','android','web') then raise exception 'invalid_platform'; end if;
  delete from public.device_tokens where token = p_token and user_id <> v_uid;
  insert into public.device_tokens (user_id, token, platform, last_seen_at)
  values (v_uid, p_token, p_platform, now())
  on conflict (user_id, token) do update set platform = excluded.platform, last_seen_at = now();
end;
$$;
revoke all on function public.register_device_token(text, text) from public, anon;
grant execute on function public.register_device_token(text, text) to authenticated;

-- 3) item_locations + fuzz/set/get_item_exact_location
create table if not exists public.item_locations (
  item_id uuid primary key references public.items(id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  updated_at timestamptz not null default now()
);
alter table public.item_locations enable row level security;

create or replace function public.fuzz_coordinate(p_lat double precision, p_lng double precision)
 returns table(lat double precision, lng double precision)
 language plpgsql
as $$
declare
  v_dist double precision := 300 + random() * 200;
  v_bearing double precision := random() * 2 * pi();
begin
  lat := p_lat + (v_dist * cos(v_bearing)) / 111320.0;
  lng := p_lng + (v_dist * sin(v_bearing)) / (111320.0 * cos(radians(p_lat)));
  return next;
end;
$$;
revoke all on function public.fuzz_coordinate(double precision, double precision) from public, anon, authenticated;

create or replace function public.set_item_location(p_item_id uuid, p_lat double precision, p_lng double precision)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $$
declare v_old record; v_f record;
begin
  select latitude, longitude into v_old from public.item_locations where item_id = p_item_id;
  if found and abs(v_old.latitude - p_lat) < 1e-6 and abs(v_old.longitude - p_lng) < 1e-6 then
    return;
  end if;
  select * into v_f from public.fuzz_coordinate(p_lat, p_lng);
  insert into public.item_locations(item_id, latitude, longitude, updated_at)
  values (p_item_id, p_lat, p_lng, now())
  on conflict (item_id) do update set latitude = excluded.latitude, longitude = excluded.longitude, updated_at = now();
  update public.items set latitude = v_f.lat, longitude = v_f.lng, updated_at = now() where id = p_item_id;
end;
$$;
revoke all on function public.set_item_location(uuid, double precision, double precision) from public, anon, authenticated;
grant execute on function public.set_item_location(uuid, double precision, double precision) to service_role;

create or replace function public.get_item_exact_location(p_item_id uuid)
 returns table(latitude double precision, longitude double precision)
 language plpgsql
 security definer
 set search_path to 'public'
as $$
begin
  if not exists (select 1 from public.items where id = p_item_id and user_id = auth.uid()) then
    raise exception 'unauthorized';
  end if;
  return query select l.latitude, l.longitude from public.item_locations l where l.item_id = p_item_id;
end;
$$;
revoke all on function public.get_item_exact_location(uuid) from public, anon;
grant execute on function public.get_item_exact_location(uuid) to authenticated;

-- 4) register_user_urban_area
create or replace function public.register_user_urban_area(p_area_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $$
begin
  if auth.uid() is null or p_area_id is null then return; end if;
  insert into public.user_profiles (user_id, urban_area_id)
  values (auth.uid(), p_area_id)
  on conflict (user_id) do update
    set urban_area_id = coalesce(public.user_profiles.urban_area_id, excluded.urban_area_id),
        updated_at = now();
end;
$$;
revoke all on function public.register_user_urban_area(uuid) from public, anon;
grant execute on function public.register_user_urban_area(uuid) to authenticated;
