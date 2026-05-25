
insert into public.urban_areas (name, country, lat, lng, is_autonomous) values
  ('Paris Urban Area','France',48.8566,2.3522,true),
  ('Berlin Urban Area','Germany',52.5200,13.4050,true),
  ('Madrid Urban Area','Spain',40.4168,-3.7038,true),
  ('Barcelona Urban Area','Spain',41.3851,2.1734,true),
  ('Amsterdam Urban Area','Netherlands',52.3676,4.9041,true),
  ('Vienna Urban Area','Austria',48.2082,16.3738,true),
  ('Brussels Urban Area','Belgium',50.8503,4.3517,true),
  ('Lisbon Urban Area','Portugal',38.7223,-9.1393,true),
  ('Prague Urban Area','Czech Republic',50.0755,14.4378,true),
  ('Athens Urban Area','Greece',37.9838,23.7275,true),
  ('Warsaw Urban Area','Poland',52.2297,21.0122,true),
  ('Stockholm Urban Area','Sweden',59.3293,18.0686,true),
  ('Copenhagen Urban Area','Denmark',55.6761,12.5683,true),
  ('Dublin Urban Area','Ireland',53.3498,-6.2603,true),
  ('London Urban Area','United Kingdom',51.5074,-0.1278,true),
  ('Manchester Urban Area','United Kingdom',53.4808,-2.2426,true),
  ('New York Urban Area','United States',40.7128,-74.0060,true),
  ('Los Angeles Urban Area','United States',34.0522,-118.2437,true),
  ('Chicago Urban Area','United States',41.8781,-87.6298,true),
  ('San Francisco Urban Area','United States',37.7749,-122.4194,true),
  ('Miami Urban Area','United States',25.7617,-80.1918,true),
  ('Boston Urban Area','United States',42.3601,-71.0589,true),
  ('Seattle Urban Area','United States',47.6062,-122.3321,true),
  ('Mexico City Urban Area','Mexico',19.4326,-99.1332,true),
  ('São Paulo Urban Area','Brazil',-23.5505,-46.6333,true),
  ('Rio de Janeiro Urban Area','Brazil',-22.9068,-43.1729,true),
  ('Buenos Aires Urban Area','Argentina',-34.6037,-58.3816,true),
  ('Bogotá Urban Area','Colombia',4.7110,-74.0721,true),
  ('Lima Urban Area','Peru',-12.0464,-77.0428,true),
  ('Santiago Urban Area','Chile',-33.4489,-70.6693,true);

insert into public.urban_area_aliases (alias, country, urban_area_id)
select a.alias, ua.country, ua.id
from (values
  ('paris','Paris Urban Area'), ('parigi','Paris Urban Area'),
  ('berlin','Berlin Urban Area'), ('berlino','Berlin Urban Area'),
  ('madrid','Madrid Urban Area'),
  ('barcelona','Barcelona Urban Area'), ('barcellona','Barcelona Urban Area'),
  ('amsterdam','Amsterdam Urban Area'),
  ('vienna','Vienna Urban Area'), ('wien','Vienna Urban Area'),
  ('brussels','Brussels Urban Area'), ('bruxelles','Brussels Urban Area'),
  ('lisbon','Lisbon Urban Area'), ('lisboa','Lisbon Urban Area'), ('lisbona','Lisbon Urban Area'),
  ('prague','Prague Urban Area'), ('praha','Prague Urban Area'), ('praga','Prague Urban Area'),
  ('athens','Athens Urban Area'), ('atene','Athens Urban Area'),
  ('warsaw','Warsaw Urban Area'), ('warszawa','Warsaw Urban Area'), ('varsavia','Warsaw Urban Area'),
  ('stockholm','Stockholm Urban Area'), ('stoccolma','Stockholm Urban Area'),
  ('copenhagen','Copenhagen Urban Area'), ('københavn','Copenhagen Urban Area'), ('copenaghen','Copenhagen Urban Area'),
  ('dublin','Dublin Urban Area'), ('dublino','Dublin Urban Area'),
  ('london','London Urban Area'), ('londra','London Urban Area'),
  ('manchester','Manchester Urban Area'),
  ('new york','New York Urban Area'), ('nyc','New York Urban Area'),
  ('los angeles','Los Angeles Urban Area'), ('la','Los Angeles Urban Area'),
  ('chicago','Chicago Urban Area'),
  ('san francisco','San Francisco Urban Area'), ('sf','San Francisco Urban Area'),
  ('miami','Miami Urban Area'),
  ('boston','Boston Urban Area'),
  ('seattle','Seattle Urban Area'),
  ('mexico city','Mexico City Urban Area'), ('ciudad de méxico','Mexico City Urban Area'), ('città del messico','Mexico City Urban Area'),
  ('são paulo','São Paulo Urban Area'), ('sao paulo','São Paulo Urban Area'), ('san paolo','São Paulo Urban Area'),
  ('rio de janeiro','Rio de Janeiro Urban Area'), ('rio','Rio de Janeiro Urban Area'),
  ('buenos aires','Buenos Aires Urban Area'),
  ('bogota','Bogotá Urban Area'), ('bogotá','Bogotá Urban Area'),
  ('lima','Lima Urban Area'),
  ('santiago','Santiago Urban Area')
) a(alias, ua_name)
join public.urban_areas ua on ua.name = a.ua_name;

-- Match aliases ignoring country, so the user's free-text country field
-- doesn't need to be consistent with the seed data.
create or replace function public.resolve_urban_area(
  p_city text,
  p_country text default null,
  p_lat double precision default null,
  p_lng double precision default null
) returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_city is not null and length(trim(p_city)) > 0 then
    select urban_area_id into v_id
    from urban_area_aliases
    where lower(alias) = lower(trim(p_city))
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
