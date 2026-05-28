
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS premium_last_unlock_at timestamptz;

CREATE OR REPLACE FUNCTION public.claim_item(p_item_id uuid, p_claimer_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_balance integer;
  v_claim_id uuid;
  v_owner_id uuid;
  v_existing_pending uuid;
  v_existing_user_claim uuid;
  v_item_status text;
  v_is_subscriber boolean;
  v_last_unlock timestamptz;
BEGIN
  SELECT user_id, status INTO v_owner_id, v_item_status FROM items WHERE id = p_item_id;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'item_not_found';
  END IF;

  IF v_owner_id = p_claimer_id THEN
    RAISE EXCEPTION 'cannot_claim_own_item';
  END IF;

  SELECT id INTO v_existing_user_claim
  FROM claims
  WHERE item_id = p_item_id
    AND claimer_id = p_claimer_id
    AND status IN ('pending', 'queued')
  LIMIT 1;
  IF v_existing_user_claim IS NOT NULL THEN
    RAISE EXCEPTION 'already_claimed_by_user';
  END IF;

  v_is_subscriber := public.has_active_subscription(p_claimer_id, 'sandbox')
                  OR public.has_active_subscription(p_claimer_id, 'live');

  -- Premium daily-unlock enforcement: 1 unlock per calendar day (Europe/Rome)
  IF v_is_subscriber THEN
    SELECT premium_last_unlock_at INTO v_last_unlock
    FROM user_profiles WHERE user_id = p_claimer_id;
    IF v_last_unlock IS NOT NULL
       AND (v_last_unlock AT TIME ZONE 'Europe/Rome')::date
         = (now() AT TIME ZONE 'Europe/Rome')::date THEN
      RAISE EXCEPTION 'premium_daily_limit_reached';
    END IF;
  END IF;

  SELECT id INTO v_existing_pending FROM claims
  WHERE item_id = p_item_id AND status = 'pending' LIMIT 1;

  IF v_item_status = 'available' AND v_existing_pending IS NULL THEN
    IF NOT v_is_subscriber THEN
      SELECT balance INTO v_balance FROM user_tokens WHERE user_id = p_claimer_id FOR UPDATE;
      IF v_balance IS NULL OR v_balance < 1 THEN
        RAISE EXCEPTION 'insufficient_tokens';
      END IF;
      UPDATE user_tokens SET balance = balance - 1, updated_at = now() WHERE user_id = p_claimer_id;
    END IF;

    INSERT INTO claims (item_id, claimer_id, status)
    VALUES (p_item_id, p_claimer_id, 'pending')
    RETURNING id INTO v_claim_id;

    UPDATE items SET status = 'in_negotiation', updated_at = now() WHERE id = p_item_id;

    IF v_is_subscriber THEN
      UPDATE user_profiles SET premium_last_unlock_at = now(), updated_at = now()
        WHERE user_id = p_claimer_id;
    END IF;

    RETURN v_claim_id;
  END IF;

  IF v_item_status NOT IN ('available', 'in_negotiation') THEN
    RAISE EXCEPTION 'item_not_available';
  END IF;

  IF NOT v_is_subscriber THEN
    RAISE EXCEPTION 'item_already_claimed';
  END IF;

  INSERT INTO claims (item_id, claimer_id, status)
  VALUES (p_item_id, p_claimer_id, 'queued')
  RETURNING id INTO v_claim_id;

  UPDATE user_profiles SET premium_last_unlock_at = now(), updated_at = now()
    WHERE user_id = p_claimer_id;

  RETURN v_claim_id;
END;
$function$;
