-- =====================================================================
-- ReToken redesign — BLOCCO 2 : motore di clustering emergente
-- =====================================================================
-- recompute_clusters() ricostruisce le Urban Area dall'attivita reale (30g):
--   1. attivita per cella (utenti distinti, scambi completati, coppie distinte)
--   2. "centri" = massimi locali entro R_JOIN (mean-shift / canopy clustering)
--   3. ogni cella attiva -> centro piu vicino entro R_JOIN
--   4. aggregazione per cluster -> status nascent/autonomous per soglia
--   5. identita stabile: match per seed_cell, poi per prossimita ad area esistente
--   6. assegnazione urban_area_id a zone e utenti (da attivita verificata)
-- Espansione/split/merge emergono naturalmente dai massimi locali sulla griglia.

create or replace function public.recompute_clusters()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  -- ---- parametri (tunable in un solo punto) ----
  c_window      interval := interval '30 days';
  c_r_join_km   double precision := 30;   -- raggio aggregazione cella->centro
  c_match_km    double precision := 30;   -- riuso di un'area esistente per prossimita
  c_t_seed      numeric := 3;             -- attivita minima per essere un centro candidato
  c_t_auto      integer := 20;            -- utenti distinti per cluster -> autonomous
  -- ----------------------------------------------
  r record;
  v_area uuid;
  v_count integer := 0;
  v_status text;
begin
  -- 0) pulizia tabelle temporanee
  drop table if exists tmp_recent, tmp_cellact, tmp_centers, tmp_assign, tmp_cluster, tmp_userarea;

  -- 1) scambi completati recenti, con cella dell'oggetto
  create temp table tmp_recent on commit drop as
    select c.id as claim_id, c.claimer_id, i.user_id as owner_id,
           public.geo_cell(i.latitude, i.longitude) as cell
    from claims c
    join items i on i.id = c.item_id
    where c.status = 'completed'
      and c.updated_at > now() - c_window
      and i.latitude is not null and i.longitude is not null;

  -- 2) attivita per cella
  create temp table tmp_cellact on commit drop as
    with participants as (
      select cell, owner_id as uid from tmp_recent where cell is not null
      union all
      select cell, claimer_id from tmp_recent where cell is not null
    ),
    users as (
      select cell, count(distinct uid) as n_users from participants group by cell
    ),
    completed as (
      select cell, count(*) as n_completed from tmp_recent where cell is not null group by cell
    ),
    pairs as (
      select cell, count(*) as n_pairs from (
        select distinct cell, least(owner_id, claimer_id) a, greatest(owner_id, claimer_id) b
        from tmp_recent where cell is not null
      ) p group by cell
    )
    select u.cell,
           public.geo_cell_lat(u.cell) as lat,
           public.geo_cell_lng(u.cell) as lng,
           u.n_users,
           coalesce(cp.n_completed, 0) as n_completed,
           coalesce(pr.n_pairs, 0) as n_pairs,
           -- pesi: w_u=1, w_x=2, w_e=3 (interazione tra persone diverse > volume grezzo)
           (u.n_users + 2 * coalesce(cp.n_completed,0) + 3 * coalesce(pr.n_pairs,0))::numeric as activity
    from users u
    left join completed cp on cp.cell = u.cell
    left join pairs pr on pr.cell = u.cell;

  -- 3) centri = massimi locali entro R_JOIN (nessun'altra cella piu attiva nel raggio)
  create temp table tmp_centers on commit drop as
    select c1.cell, c1.lat, c1.lng, c1.activity
    from tmp_cellact c1
    where c1.activity >= c_t_seed
      and not exists (
        select 1 from tmp_cellact c2
        where c2.cell <> c1.cell
          and (c2.activity > c1.activity
               or (c2.activity = c1.activity and c2.cell < c1.cell))
          and public.km_distance(c1.lat, c1.lng, c2.lat, c2.lng) <= c_r_join_km
      );

  -- 4) ogni cella attiva -> centro piu vicino entro R_JOIN
  create temp table tmp_assign on commit drop as
    select ca.cell, ca.lat, ca.lng, ca.activity,
      (select ce.cell from tmp_centers ce
        where public.km_distance(ca.lat, ca.lng, ce.lat, ce.lng) <= c_r_join_km
        order by public.km_distance(ca.lat, ca.lng, ce.lat, ce.lng) asc, ce.cell asc
        limit 1) as center_cell
    from tmp_cellact ca;

  -- 5) aggregazione per cluster (centro) : utenti distinti dell'intero cluster
  create temp table tmp_cluster on commit drop as
    with members as (
      select a.cell, a.center_cell from tmp_assign a where a.center_cell is not null
    ),
    cluster_participants as (
      select m.center_cell, p.uid
      from members m
      join (
        select cell, owner_id as uid from tmp_recent where cell is not null
        union all
        select cell, claimer_id from tmp_recent where cell is not null
      ) p on p.cell = m.cell
    ),
    cluster_users as (
      select center_cell, count(distinct uid) as n_users
      from cluster_participants group by center_cell
    ),
    cluster_act as (
      select center_cell, sum(activity) as activity
      from tmp_assign where center_cell is not null group by center_cell
    )
    select ce.cell as center_cell, ce.lat, ce.lng,
           coalesce(cu.n_users, 0) as n_users,
           coalesce(cak.activity, 0) as activity
    from tmp_centers ce
    left join cluster_users cu on cu.center_cell = ce.cell
    left join cluster_act cak on cak.center_cell = ce.cell;

  -- 6) materializza urban_areas per ogni cluster (identita stabile)
  for r in select * from tmp_cluster loop
    v_status := case when r.n_users >= c_t_auto then 'autonomous' else 'nascent' end;

    -- 6a) match per seed_cell (cluster gia esistente)
    select id into v_area from urban_areas where seed_cell = r.center_cell limit 1;

    -- 6b) altrimenti riusa un'area esistente vicina (preserva nomi e storico vincitori)
    if v_area is null then
      select id into v_area from urban_areas
      where lat is not null and lng is not null
        and public.km_distance(lat, lng, r.lat, r.lng) <= c_match_km
      order by public.km_distance(lat, lng, r.lat, r.lng) asc
      limit 1;
    end if;

    -- 6c) altrimenti crea una nuova area emergente
    if v_area is null then
      insert into urban_areas (name, country, lat, lng, is_autonomous, status, seed_cell)
      values ('Urban Area ' || round(r.lat::numeric, 2) || ', ' || round(r.lng::numeric, 2),
              'Unknown', r.lat, r.lng, v_status = 'autonomous', v_status, r.center_cell)
      returning id into v_area;
    end if;

    update urban_areas
      set seed_cell = r.center_cell,
          lat = r.lat, lng = r.lng,
          status = v_status,
          is_autonomous = (v_status = 'autonomous'),
          activity_score = r.activity,
          active_users = r.n_users,
          last_clustered_at = now(),
          updated_at = now()
      where id = v_area;

    -- 6d) collega le celle del cluster a questa area (upsert zones)
    insert into zones (cell, centroid_lat, centroid_lng, urban_area_id, activity_score, updated_at)
    select a.cell, a.lat, a.lng, v_area, a.activity, now()
    from tmp_assign a
    where a.center_cell = r.center_cell
    on conflict (cell) do update
      set urban_area_id = excluded.urban_area_id,
          centroid_lat = excluded.centroid_lat,
          centroid_lng = excluded.centroid_lng,
          activity_score = excluded.activity_score,
          updated_at = now();

    v_count := v_count + 1;
  end loop;

  -- 7) isteresi/merge : aree senza cluster attivo questo ciclo -> dormant
  update urban_areas
    set status = 'dormant', is_autonomous = false, updated_at = now()
  where seed_cell is not null
    and (last_clustered_at is null or last_clustered_at < now() - interval '1 hour');

  -- 8) celle orfane (nessun centro nel raggio) -> staccate da ogni area
  update zones z set urban_area_id = null, updated_at = now()
  where z.cell in (select cell from tmp_assign where center_cell is null);

  -- 9) assegnazione area all'utente : cluster dove ha PIU scambi completati (attivita verificata)
  create temp table tmp_userarea on commit drop as
    with uc as (
      select p.uid, z.urban_area_id, count(*) as n
      from (
        select cell, owner_id as uid from tmp_recent where cell is not null
        union all
        select cell, claimer_id from tmp_recent where cell is not null
      ) p
      join zones z on z.cell = p.cell
      where z.urban_area_id is not null
      group by p.uid, z.urban_area_id
    ),
    ranked as (
      select uid, urban_area_id,
             row_number() over (partition by uid order by n desc, urban_area_id) as rn
      from uc
    )
    select uid, urban_area_id from ranked where rn = 1;

  update user_profiles up
    set urban_area_id = ua.urban_area_id, updated_at = now()
  from tmp_userarea ua
  where ua.uid = up.user_id
    and up.urban_area_id is distinct from ua.urban_area_id;

  return v_count;
end;
$$;

revoke execute on function public.recompute_clusters() from public, anon, authenticated;

-- Backward-compat: la vecchia funzione (no-op) ora delega al nuovo motore.
create or replace function public.recompute_urban_area_autonomy()
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.recompute_clusters();
end;
$$;

revoke execute on function public.recompute_urban_area_autonomy() from public, anon, authenticated;
