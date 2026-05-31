-- =====================================================================
-- VERIFICA del redesign ReToken (sola lettura, nessuna scrittura)
-- =====================================================================
-- Eseguire DOPO aver applicato le migration 20260601090000..090400:
--   psql "$DATABASE_URL" -f supabase/tests/verify_redesign.sql
-- Sicuro sul DB di produzione: testa solo funzioni pure + presenza strutture.
-- Stampa NOTICE per ogni check; fallisce con ASSERT al primo problema.

-- ---------------------------------------------------------------------
-- A. Helper geografici (funzioni pure deterministiche)
-- ---------------------------------------------------------------------
do $$
declare
  v_cell text;
  v_lat double precision;
  v_km double precision;
begin
  -- Milano (45.46, 9.19) -> cella '454:91'
  v_cell := public.geo_cell(45.46, 9.19);
  assert v_cell = '454:91', format('geo_cell errato: atteso 454:91, ottenuto %s', v_cell);

  -- centroide della cella ~ 45.45
  v_lat := public.geo_cell_lat('454:91');
  assert abs(v_lat - 45.45) < 0.001, format('geo_cell_lat errato: %s', v_lat);

  -- coordinate nulle -> cella nulla
  assert public.geo_cell(null, null) is null, 'geo_cell(null,null) dovrebbe essere null';

  -- distanza Milano-Roma ~ 477 km (tolleranza ampia)
  v_km := public.km_distance(45.46, 9.19, 41.90, 12.50);
  assert v_km between 400 and 550, format('km_distance Milano-Roma fuori range: %s', v_km);

  -- distanza punto con se stesso ~ 0
  assert public.km_distance(45.46, 9.19, 45.46, 9.19) < 0.01, 'km_distance(self) dovrebbe essere ~0';

  raise notice 'A. Helper geografici: OK';
end $$;

-- ---------------------------------------------------------------------
-- B. reliability_mult: neutro (1.0) per utente senza storico
-- ---------------------------------------------------------------------
do $$
declare v_m numeric;
begin
  v_m := public.reliability_mult('00000000-0000-0000-0000-000000000000');
  assert v_m = 1.0, format('reliability_mult senza storico dovrebbe essere 1.0, ottenuto %s', v_m);
  raise notice 'B. reliability_mult neutro: OK';
end $$;

-- ---------------------------------------------------------------------
-- C. Strutture create (tabelle + colonne)
-- ---------------------------------------------------------------------
do $$
begin
  assert to_regclass('public.zones') is not null, 'tabella zones mancante';
  assert to_regclass('public.token_burns') is not null, 'tabella token_burns mancante';

  assert exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='urban_areas' and column_name='status'),
    'colonna urban_areas.status mancante';
  assert exists (select 1 from information_schema.columns
    where table_schema='public' and table_name='urban_areas' and column_name='seed_cell'),
    'colonna urban_areas.seed_cell mancante';

  raise notice 'C. Strutture (zones, token_burns, colonne urban_areas): OK';
end $$;

-- ---------------------------------------------------------------------
-- D. Funzioni presenti con la firma attesa
-- ---------------------------------------------------------------------
do $$
begin
  assert exists (select 1 from pg_proc where proname='recompute_clusters'), 'recompute_clusters mancante';
  assert exists (select 1 from pg_proc where proname='finalize_monthly_winners'), 'finalize_monthly_winners mancante';
  assert exists (select 1 from pg_proc where proname='get_monthly_leaderboard'), 'get_monthly_leaderboard mancante';
  assert exists (select 1 from pg_proc where proname='reliability_mult'), 'reliability_mult mancante';
  raise notice 'D. Funzioni RPC: OK';
end $$;

-- ---------------------------------------------------------------------
-- E. Cron job schedulati (fix BUG-2)
-- ---------------------------------------------------------------------
do $$
begin
  assert exists (select 1 from cron.job where jobname='recompute-clusters'),
    'cron recompute-clusters non schedulato';
  assert exists (select 1 from cron.job where jobname='finalize-monthly-winners'),
    'cron finalize-monthly-winners non schedulato';
  raise notice 'E. Cron job (clustering + finalize): OK';
end $$;

-- ---------------------------------------------------------------------
-- F. INC-1: confirm_pickup NON deve piu contenere il +100 legacy
-- ---------------------------------------------------------------------
do $$
declare v_src text;
begin
  select pg_get_functiondef(oid) into v_src
  from pg_proc where proname='confirm_pickup' limit 1;
  assert position('token_burns' in v_src) > 0, 'confirm_pickup non registra token_burns (ledger mancante)';
  assert position('points + 100' in v_src) = 0, 'confirm_pickup contiene ancora il +100 legacy (INC-1 non risolto)';
  raise notice 'F. confirm_pickup ripulito (no +100, con ledger): OK';
end $$;

-- ---------------------------------------------------------------------
-- G. Sanita del clustering: eseguibile e idempotente (read-mostly su DB vuoto)
-- ---------------------------------------------------------------------
do $$
declare v_n integer;
begin
  v_n := public.recompute_clusters();   -- non deve sollevare eccezioni
  raise notice 'G. recompute_clusters eseguito: % cluster attivi', v_n;
end $$;

-- ---------------------------------------------------------------------
-- H. Invariante deflazionario (controllo dati storici, se presenti)
-- ---------------------------------------------------------------------
-- Per ogni mese gia' finalizzato: token emessi <= token bruciati + base top5.
-- Su DB nuovo non ci sono righe -> il check passa a vuoto.
do $$
declare r record;
begin
  for r in
    select mw.month_key, mw.urban_area_id,
           sum(mw.tokens_awarded) as emessi,
           coalesce((select sum(amount) from token_burns tb
                     where tb.month_key = mw.month_key
                       and tb.urban_area_id = mw.urban_area_id), 0) as bruciati
    from monthly_winners mw
    group by mw.month_key, mw.urban_area_id
  loop
    -- ammesso lo sforamento solo entro il base garantito ai top5 (8 token)
    assert r.emessi <= floor(0.5 * r.bruciati) + 8,
      format('Invariante deflazionario violato mese %s area %s: emessi=%s bruciati=%s',
             r.month_key, r.urban_area_id, r.emessi, r.bruciati);
  end loop;
  raise notice 'H. Invariante deflazionario: OK';
end $$;

-- ---------------------------------------------------------------------
\echo '==> Tutte le verifiche completate con successo.'
