-- Make the urban area resolve to the user's actual municipality/comune and
-- create it on the fly. Previously only ~50 Italian cities were seeded, so users
-- elsewhere (e.g. Hamburg) resolved to NULL and the leaderboard stayed stuck on
-- "all nations". Now: match an existing area by alias/name, otherwise create one
-- named after the geocoded municipality. Function becomes VOLATILE (it writes).

create or replace function public.resolve_urban_area(
  p_city text,
  p_country text default null,
  p_lat double precision default null,
  p_lng double precision default null
) returns uuid
language plpgsql
volatile
security definer
set search_path to 'public'
as $function$
declare
  v_id uuid;
  v_city text := nullif(btrim(p_city), '');
  v_country text := coalesce(nullif(btrim(p_country), ''), '');
begin
  -- No municipality name: fall back to the nearest existing area within 40 km.
  if v_city is null then
    if p_lat is not null and p_lng is not null then
      select id into v_id from urban_areas
      where is_autonomous = true and lat is not null and lng is not null
        and 6371*acos(least(1.0, greatest(-1.0,
              cos(radians(p_lat))*cos(radians(lat))*cos(radians(lng)-radians(p_lng))
              + sin(radians(p_lat))*sin(radians(lat))))) <= 40
      order by 6371*acos(least(1.0, greatest(-1.0,
              cos(radians(p_lat))*cos(radians(lat))*cos(radians(lng)-radians(p_lng))
              + sin(radians(p_lat))*sin(radians(lat))))) asc
      limit 1;
    end if;
    return v_id;
  end if;

  -- 1) existing area by alias
  select urban_area_id into v_id from urban_area_aliases
   where lower(alias) = lower(v_city) limit 1;
  if v_id is not null then return v_id; end if;

  -- 2) existing area by name (pre-seeded "<City> Urban Area" or earlier auto-created)
  select id into v_id from urban_areas
   where lower(name) = lower(v_city) or lower(name) = lower(v_city || ' Urban Area')
   limit 1;
  if v_id is not null then
    if not exists (select 1 from urban_area_aliases where lower(alias) = lower(v_city)) then
      insert into urban_area_aliases (urban_area_id, alias, country) values (v_id, lower(v_city), v_country);
    end if;
    return v_id;
  end if;

  -- Guard against obviously bad/abusive names (the input is normally a geocoded
  -- city, but the RPC is callable directly).
  if length(v_city) < 2 or v_city ~* '(https?:|[<>])' then
    return null;
  end if;

  -- 3) create the municipality as its own urban area
  insert into urban_areas (name, country, lat, lng, is_autonomous, status)
  values (
    left(v_city, 80) || ' Urban Area',
    v_country,
    p_lat, p_lng,
    true,
    coalesce((select status from urban_areas where is_autonomous = true limit 1), 'active')
  )
  returning id into v_id;

  insert into urban_area_aliases (urban_area_id, alias, country) values (v_id, lower(v_city), v_country);
  return v_id;
end;
$function$;
