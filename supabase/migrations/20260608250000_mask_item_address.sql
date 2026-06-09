-- P0-4: items.address exposed the exact street/civico to everyone.
-- Now items.address stores only the ZONE-level label (quartiere/città, no street)
-- and the full address goes to item_locations.full_address (service-role only).
-- Owner + active claimer read the full address via get_item_full_address().

alter table public.item_locations
  add column if not exists full_address text;

-- Owner OR active claimer can read the full address (for meetup coordination).
create or replace function public.get_item_full_address(p_item_id uuid)
 returns text
 language plpgsql
 stable
 security definer
 set search_path to 'public'
as $function$
declare
  v_addr text;
  v_owner uuid;
begin
  select user_id into v_owner from items where id = p_item_id;
  if v_owner is null then return null; end if;

  -- Owner always sees their own item's full address.
  if auth.uid() = v_owner then
    select full_address into v_addr from item_locations where item_id = p_item_id;
    return v_addr;
  end if;

  -- Active claimer (pending claim on this item) sees it too (for meetup).
  if exists (
    select 1 from claims
    where item_id = p_item_id and claimer_id = auth.uid() and status = 'pending'
  ) then
    select full_address into v_addr from item_locations where item_id = p_item_id;
    return v_addr;
  end if;

  return null;
end;
$function$;

revoke all on function public.get_item_full_address(uuid) from public, anon;
grant execute on function public.get_item_full_address(uuid) to authenticated;

-- Update set_item_location to also store the full address.
create or replace function public.set_item_location(
  p_item_id uuid,
  p_lat double precision,
  p_lng double precision,
  p_full_address text default null
) returns void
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
    -- Location unchanged -> just update the full_address if provided.
    if p_full_address is not null then
      update public.item_locations set full_address = p_full_address, updated_at = now()
      where item_id = p_item_id;
    end if;
    return;
  end if;

  select * into v_f from public.fuzz_coordinate(p_lat, p_lng);

  insert into public.item_locations(item_id, latitude, longitude, full_address, updated_at)
  values (p_item_id, p_lat, p_lng, p_full_address, now())
  on conflict (item_id) do update
    set latitude = excluded.latitude, longitude = excluded.longitude,
        full_address = excluded.full_address, updated_at = now();

  update public.items set latitude = v_f.lat, longitude = v_f.lng, updated_at = now()
  where id = p_item_id;
end;
$function$;

revoke all on function public.set_item_location(uuid, double precision, double precision, text) from public, anon, authenticated;
grant execute on function public.set_item_location(uuid, double precision, double precision, text) to service_role;
