-- BUG-22 (coordinates): items.latitude/longitude exposed each item's EXACT
-- location (often the owner's home) to anyone, incl. anonymous scrapers, via the
-- public items SELECT. Fix: items.latitude/longitude now hold a STABLE random
-- offset (300-500 m) of the true point — that's what the map and distance filter
-- read. The exact coordinates move to a separate, service-role-only table; the
-- owner can read their own exact coords (for edit-mode prefill) via an RPC.
--
-- The offset is generated ONCE and persisted (not per-request) so an attacker
-- can't average many reads back to the true point.

-- Exact coordinates — readable only by service_role / SECURITY DEFINER funcs.
create table if not exists public.item_locations (
  item_id uuid primary key references public.items(id) on delete cascade,
  latitude double precision not null,
  longitude double precision not null,
  updated_at timestamptz not null default now()
);
alter table public.item_locations enable row level security;
-- No anon/authenticated policies => only service_role (and SECURITY DEFINER
-- functions running as owner) can touch this table.

-- Random offset of 300-500 m, bearing uniform on [0, 2pi).
create or replace function public.fuzz_coordinate(p_lat double precision, p_lng double precision)
 returns table(lat double precision, lng double precision)
 language plpgsql
as $function$
declare
  v_dist    double precision := 300 + random() * 200;   -- metres in [300, 500]
  v_bearing double precision := random() * 2 * pi();      -- radians
begin
  lat := p_lat + (v_dist * cos(v_bearing)) / 111320.0;
  lng := p_lng + (v_dist * sin(v_bearing)) / (111320.0 * cos(radians(p_lat)));
  return next;
end;
$function$;
revoke all on function public.fuzz_coordinate(double precision, double precision) from public, anon, authenticated;

-- Store an item's exact location + write the fuzzed point to items. Re-fuzzes
-- only when the exact coords actually change, so an edit that doesn't move the
-- item keeps the same public marker. Called by publish-item (service_role).
create or replace function public.set_item_location(p_item_id uuid, p_lat double precision, p_lng double precision)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_old record;
  v_f   record;
begin
  select latitude, longitude into v_old from public.item_locations where item_id = p_item_id;
  if found
     and abs(v_old.latitude  - p_lat) < 1e-6
     and abs(v_old.longitude - p_lng) < 1e-6 then
    return;  -- location unchanged -> keep the existing fuzzed marker
  end if;

  select * into v_f from public.fuzz_coordinate(p_lat, p_lng);

  insert into public.item_locations(item_id, latitude, longitude, updated_at)
  values (p_item_id, p_lat, p_lng, now())
  on conflict (item_id) do update
    set latitude = excluded.latitude, longitude = excluded.longitude, updated_at = now();

  update public.items set latitude = v_f.lat, longitude = v_f.lng, updated_at = now()
  where id = p_item_id;
end;
$function$;
revoke all on function public.set_item_location(uuid, double precision, double precision) from public, anon, authenticated;
grant execute on function public.set_item_location(uuid, double precision, double precision) to service_role;

-- Owner reads their own item's EXACT coords (edit-mode prefill, so re-saving
-- doesn't drift the fuzzed marker away from the true location).
create or replace function public.get_item_exact_location(p_item_id uuid)
 returns table(latitude double precision, longitude double precision)
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if not exists (select 1 from public.items where id = p_item_id and user_id = auth.uid()) then
    raise exception 'unauthorized';
  end if;
  return query select l.latitude, l.longitude from public.item_locations l where l.item_id = p_item_id;
end;
$function$;
revoke all on function public.get_item_exact_location(uuid) from public, anon;
grant execute on function public.get_item_exact_location(uuid) to authenticated;

-- Backfill: capture current exact coords, then overwrite items with fuzzed ones.
insert into public.item_locations(item_id, latitude, longitude)
select id, latitude, longitude from public.items
where latitude is not null and longitude is not null
on conflict (item_id) do nothing;

do $backfill$
declare r record; f record;
begin
  for r in select id, latitude, longitude from public.items
           where latitude is not null and longitude is not null loop
    select * into f from public.fuzz_coordinate(r.latitude, r.longitude);
    update public.items set latitude = f.lat, longitude = f.lng where id = r.id;
  end loop;
end
$backfill$;
