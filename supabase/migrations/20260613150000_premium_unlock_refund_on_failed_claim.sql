-- Premium daily-unlock refund on failed/cancelled claims.
--
-- Problem (TODO §2): claim_item sets premium_last_unlock_at = now() when a
-- subscriber claims an item (consuming the day's free unlock). Non-premium
-- claimers spend 1 Key, which is refunded (+1) when the claim is cancelled
-- (cancel_claim) or expires because the owner never replied
-- (expire_pending_claims). Premium claimers, however, were NEVER refunded the
-- unlock: a failed exchange burned their whole day even when the failure was
-- not their fault. This restores symmetry — when a non-premium claimer would
-- get their Key back, a premium claimer gets their daily unlock back.
--
-- Guard "still within the day": the daily-unlock window is per-UTC-day (see
-- 20260605230000_premium_daily_unlock_utc.sql). We only reset the unlock when
-- the cancelled claim was created on the current UTC date. This keeps the fix
-- correct across day boundaries:
--   * a claim made today and cancelled today  -> unlock refunded (re-usable today);
--   * a claim made yesterday and cancelled today -> no reset (the user can already
--     claim again today, and premium_last_unlock_at now belongs to today's claim,
--     which must not be clobbered).
-- Because a subscriber can hold at most one unlock per day, a claim created
-- today is necessarily the one that set today's premium_last_unlock_at.

-- 1. cancel_claim — base: 20260601073146 (latest), with the premium unlock refund.
CREATE OR REPLACE FUNCTION public.cancel_claim(p_claim_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
  v_was_subscriber boolean;
  v_promoted uuid;
  v_title text;
BEGIN
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status IN ('pending', 'queued');
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  SELECT user_id, title INTO v_owner_id, v_title FROM items WHERE id = v_claim.item_id;

  IF v_claim.status = 'queued' THEN
    IF p_user_id != v_claim.claimer_id THEN
      RAISE EXCEPTION 'unauthorized';
    END IF;
    UPDATE claims
       SET status = 'cancelled',
           cancelled_by = p_user_id,
           cancellation_reason = 'queue_leave',
           updated_at = now()
     WHERE id = p_claim_id;
    RETURN;
  END IF;

  IF p_user_id != v_claim.claimer_id AND p_user_id != v_owner_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  UPDATE claims
     SET status = 'cancelled',
         cancelled_by = p_user_id,
         cancellation_reason = CASE
           WHEN p_user_id = v_owner_id THEN 'owner_withdraw'
           ELSE 'claimer_giveup'
         END,
         updated_at = now()
   WHERE id = p_claim_id;

  -- Refund the claim cost. Non-subscribers get their Key back; premium
  -- subscribers get the day's unlock back (only if the claim was made today).
  v_was_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                   OR public.has_active_subscription(v_claim.claimer_id, 'live');
  IF NOT v_was_subscriber THEN
    UPDATE user_tokens SET balance = balance + 1, updated_at = now()
    WHERE user_id = v_claim.claimer_id;
  ELSIF (v_claim.created_at AT TIME ZONE 'UTC')::date = (now() AT TIME ZONE 'UTC')::date THEN
    UPDATE user_profiles
       SET premium_last_unlock_at = NULL, updated_at = now()
     WHERE user_id = v_claim.claimer_id;
  END IF;

  IF p_user_id = v_owner_id THEN
    UPDATE claims
       SET status = 'cancelled',
           cancelled_by = p_user_id,
           cancellation_reason = 'queue_clear',
           updated_at = now()
     WHERE item_id = v_claim.item_id AND status = 'queued';

    UPDATE items SET status = 'pickup_failed', updated_at = now() WHERE id = v_claim.item_id;

    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
    VALUES (
      v_claim.claimer_id,
      'pickup_expired_claimer',
      'Il proprietario ha annullato il ritiro per "' || v_title || '". Il tuo token è stato rimborsato.',
      '/item/' || v_claim.item_id,
      v_claim.item_id,
      v_claim.id,
      v_owner_id
    );

    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id)
    VALUES (
      v_owner_id,
      'pickup_expired_owner',
      'Hai annullato il ritiro per "' || v_title || '". Il ritiro è stato registrato come fallito.',
      '/profile?tab=items',
      v_claim.item_id,
      v_claim.id
    );
  ELSE
    v_promoted := public.promote_next_claim(v_claim.item_id);
    IF v_promoted IS NULL THEN
      UPDATE items SET status = 'available', updated_at = now() WHERE id = v_claim.item_id;
    END IF;
  END IF;
END;
$function$;

-- 2. expire_pending_claims — base: 20260515172313 (latest), with the premium unlock refund.
CREATE OR REPLACE FUNCTION public.expire_pending_claims()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  r RECORD;
  v_owner uuid;
  v_title text;
  v_was_subscriber boolean;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT id, item_id, claimer_id, created_at
    FROM claims
    WHERE status = 'pending' AND expires_at < now()
  LOOP
    SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = r.item_id;

    -- Mark the claim failed
    UPDATE claims
       SET status = 'cancelled',
           cancelled_by = v_owner,
           cancellation_reason = 'owner_no_response',
           updated_at = now()
     WHERE id = r.id;

    -- Refund the claim cost: Key for non-subscribers, the day's unlock for
    -- premium subscribers (only if the claim was made today, UTC).
    v_was_subscriber := public.has_active_subscription(r.claimer_id, 'sandbox')
                     OR public.has_active_subscription(r.claimer_id, 'live');
    IF NOT v_was_subscriber THEN
      UPDATE user_tokens
         SET balance = balance + 1, updated_at = now()
       WHERE user_id = r.claimer_id;
    ELSIF (r.created_at AT TIME ZONE 'UTC')::date = (now() AT TIME ZONE 'UTC')::date THEN
      UPDATE user_profiles
         SET premium_last_unlock_at = NULL, updated_at = now()
       WHERE user_id = r.claimer_id;
    END IF;

    -- Cancel queued claims for this item (no token refund: queue is premium only and free)
    UPDATE claims
       SET status = 'cancelled',
           cancellation_reason = 'queue_clear',
           updated_at = now()
     WHERE item_id = r.item_id AND status = 'queued';

    -- Mark item as pickup_failed (removes from public store)
    UPDATE items SET status = 'pickup_failed', updated_at = now() WHERE id = r.item_id;

    -- Notify claimer
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
    VALUES (
      r.claimer_id,
      'pickup_expired_claimer',
      'Il proprietario non ha risposto in tempo per "' || v_title || '". Il tuo token è stato rimborsato.',
      '/item/' || r.item_id,
      r.item_id,
      r.id,
      v_owner
    );

    -- Notify owner
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id)
    VALUES (
      v_owner,
      'pickup_expired_owner',
      'Non hai risposto in tempo alla richiesta di ritiro per "' || v_title || '". Il ritiro è fallito.',
      '/profile?tab=items',
      r.item_id,
      r.id
    );

    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;
