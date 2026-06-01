-- =====================================================================
-- ReToken redesign — BLOCCO 2 (Urban Clustering) : schema + helper geo
-- =====================================================================
-- Introduce uno strato di "zone" (celle di griglia geografica) come atomo
-- indivisibile. Le urban_areas diventano cluster emergenti di celle contigue,
-- derivati da un job periodico (vedi migration _b_). Niente estensioni esotiche
-- (no PostGIS/H3): griglia lat/lng a 0.1° (~11 km) + distanza haversine.
-- Vincolo di progetto: "semplice ma emergente", scalabile globalmente.

-- ---------------------------------------------------------------------
-- 1. Estensione tabella urban_areas (cluster dinamici)
-- ---------------------------------------------------------------------
alter table public.urban_areas
  add column if not exists status text not null default 'autonomous',  -- nascent | autonomous | dormant
  add column if not exists seed_cell text,                             -- cella-centro del cluster (identita stabile)
  add column if not exists activity_score numeric not null default 0,
  add column if not exists active_users integer not null default 0,
  add column if not exists last_clustered_at timestamptz;

-- Le 20 aree seed preesistenti restano ancore "named": status coerente con is_autonomous.
update public.urban_areas
  set status = case when is_autonomous then 'autonomous' else 'nascent' end
  where status is null;

create index if not exists urban_areas_seed_cell_idx on public.urban_areas(seed_cell);
create index if not exists urban_areas_status_idx on public.urban_areas(status);

-- ---------------------------------------------------------------------
-- 2. Tabella zones : celle di griglia con attivita aggregata (rolling 30g)
-- ---------------------------------------------------------------------
create table if not exists public.zones (
  cell text primary key,                 -- chiave griglia "latIdx:lngIdx"
  centroid_lat double precision not null,
  centroid_lng double precision not null,
  urban_area_id uuid references public.urban_areas(id) on delete set null,
  active_users integer not null default 0,
  completed_exchanges integer not null default 0,
  distinct_pairs integer not null default 0,
  activity_score numeric not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists zones_urban_area_idx on public.zones(urban_area_id);

alter table public.zones enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='zones' and policyname='Anyone can view zones') then
    create policy "Anyone can view zones" on public.zones for select using (true);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Ledger dei token bruciati (sink reale) : base del reward deflazionario
-- ---------------------------------------------------------------------
-- Una riga = 1 token realmente consumato (pickup completato da claimer non-premium).
-- attribuito all'area dove e' avvenuto lo scambio. Fonte di verita per il pool premi.
create table if not exists public.token_burns (
  id uuid primary key default gen_random_uuid(),
  month_key text not null,
  urban_area_id uuid references public.urban_areas(id) on delete set null,
  user_id uuid not null,
  claim_id uuid,
  amount integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists token_burns_month_area_idx on public.token_burns(month_key, urban_area_id);

alter table public.token_burns enable row level security;
-- nessuna policy di select pubblica: dato economico interno (accessibile solo via SECURITY DEFINER)

-- ---------------------------------------------------------------------
-- 4. Helper geografici (griglia + distanza)
-- ---------------------------------------------------------------------
-- Dimensione cella: 0.1 grado (~11 km in latitudine). Tunable in un solo punto.
create or replace function public.geo_cell(p_lat double precision, p_lng double precision)
returns text
language sql immutable
as $$
  select case
    when p_lat is null or p_lng is null then null
    else floor(p_lat * 10)::int::text || ':' || floor(p_lng * 10)::int::text
  end;
$$;

create or replace function public.geo_cell_lat(p_cell text)
returns double precision
language sql immutable
as $$
  select (split_part(p_cell, ':', 1))::numeric / 10.0 + 0.05;
$$;

create or replace function public.geo_cell_lng(p_cell text)
returns double precision
language sql immutable
as $$
  select (split_part(p_cell, ':', 2))::numeric / 10.0 + 0.05;
$$;

-- Distanza haversine in km (stessa formula gia usata in resolve_urban_area).
create or replace function public.km_distance(
  p_lat1 double precision, p_lng1 double precision,
  p_lat2 double precision, p_lng2 double precision
) returns double precision
language sql immutable
as $$
  select 6371 * acos(
    least(1.0, greatest(-1.0,
      cos(radians(p_lat1)) * cos(radians(p_lat2)) *
      cos(radians(p_lng2) - radians(p_lng1)) +
      sin(radians(p_lat1)) * sin(radians(p_lat2))
    ))
  );
$$;
