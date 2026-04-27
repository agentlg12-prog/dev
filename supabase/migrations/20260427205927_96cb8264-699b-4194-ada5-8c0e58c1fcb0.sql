
-- 1. Schema: track who cancelled and why
ALTER TABLE public.claims
  ADD COLUMN IF NOT EXISTS cancelled_by uuid,
  ADD COLUMN IF NOT EXISTS cancellation_reason text;

-- Backfill historical cancelled claims so they don't pollute future ratings
UPDATE public.claims
SET cancellation_reason = 'unknown'
WHERE status = 'cancelled' AND cancellation_reason IS NULL;

-- Helpful indexes for the rating queries
CREATE INDEX IF NOT EXISTS idx_claims_claimer_status ON public.claims (claimer_id, status);
CREATE INDEX IF NOT EXISTS idx_claims_item_status ON public.claims (item_id, status);

-- 2. Update cancel_claim to record cancelled_by + reason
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
BEGIN
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status IN ('pending', 'queued');
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  SELECT user_id INTO v_owner_id FROM items WHERE id = v_claim.item_id;

  -- Queued claims: only the claimer can leave the queue. Not counted in ratings.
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

  -- Pending claim: claimer or owner can cancel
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

  -- Refund token only if non-subscriber (and only if it was a pending paid claim)
  v_was_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                   OR public.has_active_subscription(v_claim.claimer_id, 'live');
  IF NOT v_was_subscriber THEN
    UPDATE user_tokens SET balance = balance + 1, updated_at = now()
    WHERE user_id = v_claim.claimer_id;
  END IF;

  IF p_user_id = v_owner_id THEN
    -- Owner withdrew the item: cancel the entire queue and mark withdrawn
    UPDATE claims
       SET status = 'cancelled',
           cancelled_by = p_user_id,
           cancellation_reason = 'queue_clear',
           updated_at = now()
     WHERE item_id = v_claim.item_id AND status = 'queued';
    UPDATE items SET status = 'withdrawn', updated_at = now() WHERE id = v_claim.item_id;
  ELSE
    -- Claimer cancelled: try to promote next from queue
    v_promoted := public.promote_next_claim(v_claim.item_id);
    IF v_promoted IS NULL THEN
      UPDATE items SET status = 'available', updated_at = now() WHERE id = v_claim.item_id;
    END IF;
  END IF;
END;
$function$;

-- 3. Update confirm_pickup to also clear queued claims with reason
CREATE OR REPLACE FUNCTION public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
BEGIN
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status = 'pending';
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  IF p_user_id != v_claim.claimer_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT user_id INTO v_owner_id FROM items WHERE id = v_claim.item_id;

  UPDATE claims SET status = 'completed', updated_at = now() WHERE id = p_claim_id;
  UPDATE items SET status = 'claimed', updated_at = now() WHERE id = v_claim.item_id;

  -- Cancel any remaining queued claims (item is gone). These are not the claimers' fault.
  UPDATE claims
     SET status = 'cancelled',
         cancellation_reason = 'queue_clear',
         updated_at = now()
   WHERE item_id = v_claim.item_id AND status = 'queued';

  -- Award +100 points to item owner
  INSERT INTO user_profiles (user_id, points)
  VALUES (v_owner_id, 100)
  ON CONFLICT (user_id)
  DO UPDATE SET points = user_profiles.points + 100, updated_at = now();
END;
$function$;

-- 4. Update promote_next_claim to mark queue-skip cancellations
CREATE OR REPLACE FUNCTION public.promote_next_claim(p_item_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_next_id uuid;
  v_next_claimer uuid;
  v_is_subscriber boolean;
  v_balance integer;
BEGIN
  SELECT c.id, c.claimer_id INTO v_next_id, v_next_claimer
  FROM claims c
  WHERE c.item_id = p_item_id AND c.status = 'queued'
  ORDER BY
    (public.has_active_subscription(c.claimer_id, 'sandbox')
      OR public.has_active_subscription(c.claimer_id, 'live')) DESC,
    c.created_at ASC
  LIMIT 1;

  IF v_next_id IS NULL THEN
    RETURN NULL;
  END IF;

  v_is_subscriber := public.has_active_subscription(v_next_claimer, 'sandbox')
                  OR public.has_active_subscription(v_next_claimer, 'live');

  -- Non-subscriber promotion would require a token: if not enough, skip and try next
  IF NOT v_is_subscriber THEN
    SELECT balance INTO v_balance FROM user_tokens WHERE user_id = v_next_claimer FOR UPDATE;
    IF v_balance IS NULL OR v_balance < 1 THEN
      UPDATE claims
         SET status = 'cancelled',
             cancellation_reason = 'queue_no_tokens',
             updated_at = now()
       WHERE id = v_next_id;
      RETURN public.promote_next_claim(p_item_id);
    END IF;
    UPDATE user_tokens SET balance = balance - 1, updated_at = now() WHERE user_id = v_next_claimer;
  END IF;

  UPDATE claims SET status = 'pending', updated_at = now(), expires_at = now() + interval '3 days'
  WHERE id = v_next_id;

  UPDATE items SET status = 'in_negotiation', updated_at = now() WHERE id = p_item_id;
  RETURN v_next_id;
END;
$function$;

-- 5. Aggregated reliability stats, exposed safely via SECURITY DEFINER
CREATE OR REPLACE FUNCTION public.get_user_reliability(p_user_id uuid)
 RETURNS TABLE (
   publisher_completed integer,
   publisher_failed    integer,
   claimer_completed   integer,
   claimer_failed      integer,
   published_count     integer
 )
 LANGUAGE sql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  WITH pub AS (
    SELECT
      COUNT(*) FILTER (
        WHERE c.status = 'completed'
      )::int AS completed,
      COUNT(*) FILTER (
        WHERE c.status = 'cancelled'
          AND c.cancellation_reason = 'owner_withdraw'
      )::int AS failed
    FROM claims c
    JOIN items i ON i.id = c.item_id
    WHERE i.user_id = p_user_id
  ),
  cla AS (
    SELECT
      COUNT(*) FILTER (
        WHERE c.status = 'completed'
      )::int AS completed,
      COUNT(*) FILTER (
        WHERE c.status = 'cancelled'
          AND c.cancellation_reason = 'claimer_giveup'
      )::int AS failed
    FROM claims c
    WHERE c.claimer_id = p_user_id
  ),
  pubs AS (
    SELECT COUNT(*)::int AS n FROM items WHERE user_id = p_user_id
  )
  SELECT pub.completed, pub.failed, cla.completed, cla.failed, pubs.n
  FROM pub, cla, pubs;
$function$;

GRANT EXECUTE ON FUNCTION public.get_user_reliability(uuid) TO anon, authenticated;
