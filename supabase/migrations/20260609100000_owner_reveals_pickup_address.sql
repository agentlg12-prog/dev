-- The full pickup address is no longer auto-revealed to the claimer. The owner
-- explicitly unlocks it from the chat ("Sblocca posizione precisa"). If the item
-- was published without a precise street address (only zone/coords), a popup lets
-- the owner type one with the same address autocomplete used at publish time.
--
-- Adds claims.pickup_address_revealed_at and gates get_item_full_address on it.

alter table public.claims
  add column if not exists pickup_address_revealed_at timestamptz;

-- Owner sees the item's stored full_address (for the reveal UI). Claimer sees it
-- ONLY after the owner has revealed it for this specific claim.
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

  -- Owner always sees their own item's stored full address (drives the reveal UI).
  if auth.uid() = v_owner then
    select full_address into v_addr from item_locations where item_id = p_item_id;
    return v_addr;
  end if;

  -- Claimer sees the address only after the owner has revealed it.
  if exists (
    select 1 from claims
    where item_id = p_item_id
      and claimer_id = auth.uid()
      and status = 'pending'
      and pickup_address_revealed_at is not null
  ) then
    select full_address into v_addr from item_locations where item_id = p_item_id;
    return v_addr;
  end if;

  return null;
end;
$function$;

revoke all on function public.get_item_full_address(uuid) from public, anon;
grant execute on function public.get_item_full_address(uuid) to authenticated;

-- Internal helper used by reveal-pickup-address (service_role) to set both
-- item_locations.full_address (if needed) and claims.pickup_address_revealed_at
-- in one transaction. Idempotent.
create or replace function public.reveal_claim_pickup_address(
  p_claim_id uuid,
  p_address  text
) returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_item uuid;
  v_owner uuid;
  v_addr text := nullif(btrim(coalesce(p_address,'')), '');
begin
  -- Resolve claim -> item -> owner. Caller (edge fn) already authorised.
  select c.item_id, i.user_id
    into v_item, v_owner
  from claims c join items i on i.id = c.item_id
  where c.id = p_claim_id and c.status = 'pending';

  if v_item is null then raise exception 'claim_not_found_or_not_pending'; end if;

  -- If a new address is provided, update item_locations (keeps coords intact).
  if v_addr is not null then
    update item_locations set full_address = left(v_addr, 500), updated_at = now()
    where item_id = v_item;
    if not found then
      -- item_locations row missing -> create with placeholder coords from items.
      insert into item_locations (item_id, latitude, longitude, full_address)
      select v_item, latitude, longitude, left(v_addr, 500) from items where id = v_item
      on conflict (item_id) do update set full_address = excluded.full_address, updated_at = now();
    end if;
  end if;

  -- Mark the claim as revealed (first reveal wins; no-op on repeat).
  update claims set pickup_address_revealed_at = now(), updated_at = now()
  where id = p_claim_id and pickup_address_revealed_at is null;
end;
$function$;

revoke all on function public.reveal_claim_pickup_address(uuid, text) from public, anon, authenticated;
grant execute on function public.reveal_claim_pickup_address(uuid, text) to service_role;
