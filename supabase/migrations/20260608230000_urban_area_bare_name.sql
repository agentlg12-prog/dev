-- Store only the municipality name (e.g. "Roma") in urban_areas.name; the
-- "urban area of <city>" framing is now localised in the UI (Area urbana di Roma,
-- Großraum Roma, …). Strip the legacy " Urban Area" suffix and stop appending it.

update public.urban_areas
set name = btrim(regexp_replace(name, '\s+Urban Area$', '', 'i'))
where name ~* '\s+Urban Area$';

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

  -- 2) existing area by name (bare city, or legacy "<City> Urban Area")
  select id into v_id from urban_areas
   where lower(name) = lower(v_city) or lower(name) = lower(v_city || ' Urban Area')
   limit 1;
  if v_id is not null then
    if not exists (select 1 from urban_area_aliases where lower(alias) = lower(v_city)) then
      insert into urban_area_aliases (urban_area_id, alias, country) values (v_id, lower(v_city), v_country);
    end if;
    return v_id;
  end if;

  -- Guard against obviously bad/abusive names.
  if length(v_city) < 2 or v_city ~* '(https?:|[<>])' then
    return null;
  end if;

  -- 3) create the municipality as its own urban area (bare name)
  insert into urban_areas (name, country, lat, lng, is_autonomous, status)
  values (
    left(v_city, 80),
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
