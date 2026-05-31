-- =====================================================================
-- ReToken redesign — BLOCCHI 1+3+4+5 : fix coerenza, reward deflazionario, cron
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. confirm_pickup : rimuove il +100 legacy (INC-1) + registra il sink reale
-- ---------------------------------------------------------------------
-- I punti sono gestiti SOLO da handle_claim_points (via point_events). Qui si
-- registra il token bruciato nel ledger token_burns (base del pool premi).
create or replace function public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
  v_lat double precision;
  v_lng double precision;
  v_is_subscriber boolean;
  v_area uuid;
begin
  select * into v_claim from claims where id = p_claim_id and status = 'pending';
  if v_claim.id is null then
    raise exception 'claim_not_found';
  end if;

  if p_user_id != v_claim.claimer_id then
    raise exception 'unauthorized';
  end if;

  select user_id, latitude, longitude into v_owner_id, v_lat, v_lng
  from items where id = v_claim.item_id;

  -- chiusura scambio (fa scattare trg_claim_points -> punteggio di qualita)
  update claims set status = 'completed', updated_at = now() where id = p_claim_id;
  update items  set status = 'claimed',  updated_at = now() where id = v_claim.item_id;

  -- annulla eventuali claim in coda (oggetto non piu disponibile, nessuna colpa loro)
  update claims
     set status = 'cancelled',
         cancellation_reason = 'queue_clear',
         updated_at = now()
   where item_id = v_claim.item_id and status = 'queued';

  -- registra il token bruciato (solo se il claimer NON e' premium: i premium non bruciano token)
  v_is_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                  or public.has_active_subscription(v_claim.claimer_id, 'live');
  if not v_is_subscriber then
    -- area dove e' avvenuto lo scambio: cella dell'oggetto, fallback area del claimer
    select urban_area_id into v_area from zones where cell = public.geo_cell(v_lat, v_lng);
    if v_area is null then
      select urban_area_id into v_area from user_profiles where user_id = v_claim.claimer_id;
    end if;

    insert into token_burns (month_key, urban_area_id, user_id, claim_id, amount)
    values (to_char(now(),'YYYY-MM'), v_area, v_claim.claimer_id, p_claim_id, 1);
  end if;
end;
$function$;

-- ---------------------------------------------------------------------
-- 2. finalize_monthly_winners : reward DEFLAZIONARIO ancorato ai token bruciati
-- ---------------------------------------------------------------------
-- Pool(area) = floor(0.5 * token_bruciati)         -> sempre < token spesi (deflazionario)
-- Eccezione: aree quasi inattive -> base garantito ai top5 [3,2,1,1,1] (incentivo partecipazione)
-- Distribuzione proporzionale allo score dei top 10.
create or replace function public.finalize_monthly_winners(p_month_key text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now() - interval '1 day','YYYY-MM'));
  v_is_scheduled boolean := (p_month_key is null);
  v_count int := 0;
  c_beta numeric := 0.5;          -- fattore deflazionario (rilascio <= 50% del bruciato)
  c_base int[] := array[3,2,1,1,1];
  c_base_total int := 8;
  a record;
  w record;
  v_net_burned int;
  v_pool int;
  v_sum_pts int;
  v_tokens int;
begin
  if exists (select 1 from monthly_winners where month_key = v_month) then
    return 0;
  end if;

  -- una riga per ogni area autonoma
  for a in select id from urban_areas where status = 'autonomous' loop

    -- sink reale dell'area nel mese
    select coalesce(sum(amount),0) into v_net_burned
    from token_burns where month_key = v_month and urban_area_id = a.id;

    v_pool := floor(c_beta * v_net_burned);

    -- somma punteggi dei top 10 (per la ripartizione proporzionale)
    select coalesce(sum(points),0) into v_sum_pts
    from public.get_monthly_leaderboard(a.id, v_month, 10);

    if v_sum_pts <= 0 then
      continue;  -- nessun classificato in quest'area
    end if;

    for w in
      select user_id, points,
             row_number() over (order by points desc) as rnk
      from public.get_monthly_leaderboard(a.id, v_month, 10)
    loop
      if v_pool >= c_base_total then
        -- AREA ATTIVA: ripartizione proporzionale (totale = pool < bruciato). Top5 min 1.
        v_tokens := floor(v_pool::numeric * w.points / v_sum_pts);
        if w.rnk <= 5 then v_tokens := greatest(v_tokens, 1); end if;
      else
        -- AREA QUASI INATTIVA: solo base garantito ai top5 (eccezione inflazionaria limitata)
        v_tokens := case when w.rnk <= 5 then c_base[w.rnk] else 0 end;
      end if;

      if v_tokens <= 0 then continue; end if;

      insert into monthly_winners (month_key, urban_area_id, rank, user_id, points, tokens_awarded)
      values (v_month, a.id, w.rnk, w.user_id, w.points, v_tokens);

      insert into user_tokens (user_id, balance)
      values (w.user_id, v_tokens)
      on conflict (user_id) do update
        set balance = user_tokens.balance + v_tokens, updated_at = now();

      insert into notifications (user_id, type, content, link)
      values (w.user_id, 'monthly_winner',
        'Classifica mensile: ' || w.rnk || '° posto nella tua Urban Area. Hai ricevuto ' || v_tokens || ' token.',
        '/leaderboard');

      v_count := v_count + 1;
    end loop;
  end loop;

  -- nuovo mese: azzera lo specchio mensile user_profiles.points (point_events resta come storico)
  -- solo per l'esecuzione schedulata di inizio mese, non per ricalcoli manuali.
  if v_is_scheduled then
    update user_profiles set points = 0, updated_at = now() where points <> 0;
  end if;

  return v_count;
end;
$$;

revoke execute on function public.finalize_monthly_winners(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Scheduling (fix BUG-2) : i job mensili/giornalieri ora girano davvero
-- ---------------------------------------------------------------------
create extension if not exists pg_cron;

do $$ begin perform cron.unschedule('recompute-clusters'); exception when others then null; end $$;
do $$ begin perform cron.unschedule('finalize-monthly-winners'); exception when others then null; end $$;

-- Clustering ogni notte alle 03:30 (ricostruisce aree + assegna urban_area_id agli utenti)
select cron.schedule('recompute-clusters', '30 3 * * *',
  $$ select public.recompute_clusters(); $$);

-- Chiusura classifica + premi il 1° di ogni mese alle 00:05 (mese precedente)
select cron.schedule('finalize-monthly-winners', '5 0 1 * *',
  $$ select public.finalize_monthly_winners(); $$);

-- ---------------------------------------------------------------------
-- 4. Primo popolamento immediato (cosi la classifica per-area non nasce vuota)
-- ---------------------------------------------------------------------
select public.recompute_clusters();
