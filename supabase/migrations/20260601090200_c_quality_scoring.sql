-- =====================================================================
-- ReToken redesign — BLOCCO 3 : scoring di qualita (no piu volume grezzo)
-- =====================================================================
-- score = BASE[ruolo] * reliability_mult * counterpart_decay * freshness_bonus
-- - reliability_mult: riusa get_user_reliability (affidabilita conta)
-- - counterpart_decay: rendimenti decrescenti morbidi sulla stessa coppia (anti-collusion)
-- - freshness_bonus: una tantum al primo scambio in assoluto tra due utenti
-- I cap di velocita e il flag suspicious restano come rete anti-bot.

-- ---------------------------------------------------------------------
-- 1. Moltiplicatore di affidabilita ∈ [0.6, 1.2] (1.0 neutro per i nuovi)
-- ---------------------------------------------------------------------
create or replace function public.reliability_mult(p_user_id uuid)
returns numeric
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_completed integer;
  v_failed integer;
  v_rate numeric;
begin
  select (publisher_completed + claimer_completed),
         (publisher_failed + claimer_failed)
    into v_completed, v_failed
  from public.get_user_reliability(p_user_id);

  -- Nessuno storico con esito -> neutro (i nuovi non sono penalizzati)
  if coalesce(v_completed,0) + coalesce(v_failed,0) = 0 then
    return 1.0;
  end if;

  v_rate := v_completed::numeric / (v_completed + v_failed);   -- 0..1
  -- mappa lineare 0->0.6, 1->1.2
  return round(0.6 + 0.6 * v_rate, 4);
end;
$$;

-- ---------------------------------------------------------------------
-- 2. award_points : cooldown a coppia rimosso (lo gestisce il decay), cap giornaliero alzato
-- ---------------------------------------------------------------------
create or replace function public.award_points(
  p_user_id uuid,
  p_kind text,
  p_points integer,
  p_claim_id uuid default null,
  p_counterpart_id uuid default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_today_count int;
  v_month text := to_char(now(), 'YYYY-MM');
begin
  if p_user_id is null or p_points = 0 then return; end if;

  -- Cap anti-bot: max 8 eventi positivi/giorno (ora 1 evento per scambio, non piu 2).
  if p_points > 0 then
    select count(*) into v_today_count
    from point_events
    where user_id = p_user_id
      and points > 0
      and created_at::date = current_date;
    if v_today_count >= 8 then return; end if;
  end if;

  insert into point_events (user_id, counterpart_id, claim_id, kind, points, month_key)
  values (p_user_id, p_counterpart_id, p_claim_id, p_kind, p_points, v_month);

  -- user_profiles.points = specchio del punteggio del MESE corrente
  -- (azzerato da finalize_monthly_winners al cambio mese).
  insert into user_profiles (user_id, points)
  values (p_user_id, greatest(0, p_points))
  on conflict (user_id) do update
    set points = greatest(0, user_profiles.points + p_points),
        updated_at = now();
end;
$$;

revoke execute on function public.award_points(uuid, text, integer, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. handle_claim_points : punteggio composito di qualita
-- ---------------------------------------------------------------------
create or replace function public.handle_claim_points()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_owner uuid;
  v_first_exchange boolean;
  v_prior_pairs int;
  v_decay numeric;
  v_fresh numeric;
  v_owner_pts int;
  v_claimer_pts int;
  c_base_owner   numeric := 10;
  c_base_claimer numeric := 12;
begin
  if (TG_OP = 'UPDATE') and OLD.status is distinct from NEW.status then
    select user_id into v_owner from items where id = NEW.item_id;

    if NEW.status = 'completed' then
      -- primo scambio in assoluto tra i due?
      select not exists (
        select 1 from point_events
        where ((user_id = v_owner and counterpart_id = NEW.claimer_id)
            or (user_id = NEW.claimer_id and counterpart_id = v_owner))
          and points > 0
      ) into v_first_exchange;

      -- scambi gia premiati tra questa coppia nel mese corrente (per il decay)
      select count(*) into v_prior_pairs
      from point_events
      where ((user_id = v_owner and counterpart_id = NEW.claimer_id)
          or (user_id = NEW.claimer_id and counterpart_id = v_owner))
        and points > 0
        and month_key = to_char(now(), 'YYYY-MM');

      -- rendimenti decrescenti: 1, 1/2, 1/3 ... sulla stessa coppia nel mese
      v_decay := 1.0 / (1 + v_prior_pairs);
      v_fresh := case when v_first_exchange then 1.25 else 1.0 end;

      v_owner_pts := greatest(1,
        round(c_base_owner   * public.reliability_mult(v_owner)        * v_decay * v_fresh));
      v_claimer_pts := greatest(1,
        round(c_base_claimer * public.reliability_mult(NEW.claimer_id) * v_decay * v_fresh));

      perform public.award_points(v_owner, 'pickup_completed', v_owner_pts, NEW.id, NEW.claimer_id);
      perform public.award_points(NEW.claimer_id, 'claim_completed', v_claimer_pts, NEW.id, v_owner);

    elsif NEW.status = 'cancelled' and NEW.cancellation_reason = 'owner_no_response' then
      -- deterrente immediato; l'affidabilita penalizza anche nel lungo periodo
      perform public.award_points(v_owner, 'penalty_no_response', -10, NEW.id, NEW.claimer_id);
    end if;
  end if;
  return NEW;
end;
$$;

-- il trigger trg_claim_points esiste gia (after update on claims) e resta valido
