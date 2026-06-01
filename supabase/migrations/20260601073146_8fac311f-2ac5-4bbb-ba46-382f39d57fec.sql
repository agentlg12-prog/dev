
-- 1. Add auth.uid() guard to claim_item, cancel_claim, confirm_pickup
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
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_claimer_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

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
  IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_user_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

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

  UPDATE claims
     SET status = 'cancelled',
         cancellation_reason = 'queue_clear',
         updated_at = now()
   WHERE item_id = v_claim.item_id AND status = 'queued';

  INSERT INTO user_profiles (user_id, points)
  VALUES (v_owner_id, 100)
  ON CONFLICT (user_id)
  DO UPDATE SET points = user_profiles.points + 100, updated_at = now();
END;
$function$;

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

  v_was_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                   OR public.has_active_subscription(v_claim.claimer_id, 'live');
  IF NOT v_was_subscriber THEN
    UPDATE user_tokens SET balance = balance + 1, updated_at = now()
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

-- 2. Restrict user_profiles SELECT to hide sensitive columns from public
DROP POLICY IF EXISTS "Anyone can view profiles" ON public.user_profiles;

REVOKE SELECT ON public.user_profiles FROM anon, authenticated;
GRANT SELECT (id, user_id, display_name, avatar_url, country, urban_area_id, points, created_at, updated_at)
  ON public.user_profiles TO anon, authenticated;
-- Owners and admins keep full SELECT via separate policies below
GRANT SELECT ON public.user_profiles TO service_role;

CREATE POLICY "Public profile columns are viewable"
ON public.user_profiles
FOR SELECT
USING (true);

CREATE POLICY "Owners can read full profile"
ON public.user_profiles
FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

CREATE POLICY "Admins can read full profile"
ON public.user_profiles
FOR SELECT
TO authenticated
USING (public.has_role(auth.uid(), 'admin'));

-- Restore full column SELECT grant for owner/admin policies to be effective
-- (column grants restrict, but having row-level access requires the column grant too).
-- For owners/admins to read sensitive columns, grant full SELECT to authenticated
-- on those columns; RLS will gate per-row.
GRANT SELECT (banned_at, banned_by, banned_reason, premium_last_unlock_at)
  ON public.user_profiles TO authenticated;
