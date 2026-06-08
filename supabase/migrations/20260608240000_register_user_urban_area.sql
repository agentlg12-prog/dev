-- A user's urban area = the FIRST place a position was registered for them
-- (initial geo consent, leaderboard area, or a published item's address).
-- First-write-wins: once set it doesn't change. SECURITY DEFINER so it bypasses
-- the column grants and sets the row regardless of which flow calls it.

create or replace function public.register_user_urban_area(p_area_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if auth.uid() is null or p_area_id is null then
    return;
  end if;
  insert into public.user_profiles (user_id, urban_area_id)
  values (auth.uid(), p_area_id)
  on conflict (user_id) do update
    set urban_area_id = coalesce(public.user_profiles.urban_area_id, excluded.urban_area_id),
        updated_at = now();
end;
$function$;

revoke all on function public.register_user_urban_area(uuid) from public, anon;
grant execute on function public.register_user_urban_area(uuid) to authenticated;
