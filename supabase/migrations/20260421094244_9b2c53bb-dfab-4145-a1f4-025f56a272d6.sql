-- Helper: get queue position (1-based) of a user's queued claim for an item.
-- Returns NULL if user has no queued claim. Premium subscribers come first.
CREATE OR REPLACE FUNCTION public.get_queue_position(p_item_id uuid, p_user_id uuid)
RETURNS integer
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH ordered AS (
    SELECT
      c.id,
      c.claimer_id,
      ROW_NUMBER() OVER (
        ORDER BY
          (public.has_active_subscription(c.claimer_id, 'sandbox')
            OR public.has_active_subscription(c.claimer_id, 'live')) DESC,
          c.created_at ASC
      ) AS pos
    FROM claims c
    WHERE c.item_id = p_item_id AND c.status = 'queued'
  )
  SELECT pos::int FROM ordered WHERE claimer_id = p_user_id LIMIT 1;
$$;

-- Updated claim_item: subscribers can join the queue when item is in negotiation
CREATE OR REPLACE FUNCTION public.claim_item(p_item_id uuid, p_claimer_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance integer;
  v_claim_id uuid;
  v_owner_id uuid;
  v_existing_pending uuid;
  v_existing_user_claim uuid;
  v_item_status text;
  v_is_subscriber boolean;
BEGIN
  SELECT user_id, status INTO v_owner_id, v_item_status FROM items WHERE id = p_item_id;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'item_not_found';
  END IF;

  -- Owner cannot claim own item
  IF v_owner_id = p_claimer_id THEN
    RAISE EXCEPTION 'cannot_claim_own_item';
  END IF;

  -- Prevent duplicate claims by same user (pending or queued)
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

  -- Find current pending claim, if any
  SELECT id INTO v_existing_pending FROM claims
  WHERE item_id = p_item_id AND status = 'pending' LIMIT 1;

  IF v_item_status = 'available' AND v_existing_pending IS NULL THEN
    -- Standard claim path: becomes the active pending claim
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
    RETURN v_claim_id;
  END IF;

  -- Item is in negotiation (or has pending claim) -> queue path
  IF v_item_status NOT IN ('available', 'in_negotiation') THEN
    RAISE EXCEPTION 'item_not_available';
  END IF;

  -- Only subscribers can queue
  IF NOT v_is_subscriber THEN
    RAISE EXCEPTION 'item_already_claimed';
  END IF;

  -- Premium: enqueue (no token cost — subscribers never spend tokens)
  INSERT INTO claims (item_id, claimer_id, status)
  VALUES (p_item_id, p_claimer_id, 'queued')
  RETURNING id INTO v_claim_id;

  RETURN v_claim_id;
END;
$$;

-- Internal: promote the next queued claim to pending. Premium first, then chronological.
CREATE OR REPLACE FUNCTION public.promote_next_claim(p_item_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  -- Non-subscriber promotion would require a token: if not enough, cancel and try next
  IF NOT v_is_subscriber THEN
    SELECT balance INTO v_balance FROM user_tokens WHERE user_id = v_next_claimer FOR UPDATE;
    IF v_balance IS NULL OR v_balance < 1 THEN
      UPDATE claims SET status = 'cancelled', updated_at = now() WHERE id = v_next_id;
      RETURN public.promote_next_claim(p_item_id);
    END IF;
    UPDATE user_tokens SET balance = balance - 1, updated_at = now() WHERE user_id = v_next_claimer;
  END IF;

  UPDATE claims SET status = 'pending', updated_at = now(), expires_at = now() + interval '3 days'
  WHERE id = v_next_id;

  UPDATE items SET status = 'in_negotiation', updated_at = now() WHERE id = p_item_id;
  RETURN v_next_id;
END;
$$;

-- Updated cancel_claim: promote queue when active claim is cancelled
CREATE OR REPLACE FUNCTION public.cancel_claim(p_claim_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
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

  -- Queued claims: only the claimer can leave the queue
  IF v_claim.status = 'queued' THEN
    IF p_user_id != v_claim.claimer_id THEN
      RAISE EXCEPTION 'unauthorized';
    END IF;
    UPDATE claims SET status = 'cancelled', updated_at = now() WHERE id = p_claim_id;
    RETURN;
  END IF;

  -- Pending claim: claimer or owner can cancel
  IF p_user_id != v_claim.claimer_id AND p_user_id != v_owner_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  UPDATE claims SET status = 'cancelled', updated_at = now() WHERE id = p_claim_id;

  -- Refund token only if non-subscriber (and only if it was a pending paid claim)
  v_was_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                   OR public.has_active_subscription(v_claim.claimer_id, 'live');
  IF NOT v_was_subscriber THEN
    UPDATE user_tokens SET balance = balance + 1, updated_at = now()
    WHERE user_id = v_claim.claimer_id;
  END IF;

  IF p_user_id = v_owner_id THEN
    -- Owner withdrew the item: cancel the entire queue and mark withdrawn
    UPDATE claims SET status = 'cancelled', updated_at = now()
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
$$;

-- Updated confirm_pickup: cancel remaining queue (item is now claimed)
CREATE OR REPLACE FUNCTION public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
  v_q claims%ROWTYPE;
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

  -- Cancel any remaining queued claims (item is gone). Non-subscribers had no token spent yet.
  UPDATE claims SET status = 'cancelled', updated_at = now()
  WHERE item_id = v_claim.item_id AND status = 'queued';

  -- Award +100 points to item owner
  INSERT INTO user_profiles (user_id, points)
  VALUES (v_owner_id, 100)
  ON CONFLICT (user_id)
  DO UPDATE SET points = user_profiles.points + 100, updated_at = now();
END;
$$;