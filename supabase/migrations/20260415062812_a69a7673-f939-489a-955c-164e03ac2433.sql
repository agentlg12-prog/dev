
-- Update claim_item: reject if item already has a pending claim (no queue)
CREATE OR REPLACE FUNCTION public.claim_item(p_item_id uuid, p_claimer_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_balance integer;
  v_claim_id uuid;
  v_owner_id uuid;
  v_existing_claim uuid;
  v_item_status text;
BEGIN
  -- Get item owner and status
  SELECT user_id, status INTO v_owner_id, v_item_status FROM items WHERE id = p_item_id;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'item_not_found';
  END IF;

  -- Reject if item is not available
  IF v_item_status != 'available' THEN
    RAISE EXCEPTION 'item_not_available';
  END IF;

  -- Check no existing pending claim
  SELECT id INTO v_existing_claim FROM claims 
  WHERE item_id = p_item_id AND status = 'pending' LIMIT 1;
  IF v_existing_claim IS NOT NULL THEN
    RAISE EXCEPTION 'item_already_claimed';
  END IF;

  -- Lock and check balance
  SELECT balance INTO v_balance
  FROM user_tokens
  WHERE user_id = p_claimer_id
  FOR UPDATE;

  IF v_balance IS NULL OR v_balance < 1 THEN
    RAISE EXCEPTION 'insufficient_tokens';
  END IF;

  -- Deduct token
  UPDATE user_tokens
  SET balance = balance - 1, updated_at = now()
  WHERE user_id = p_claimer_id;

  -- Create claim
  INSERT INTO claims (item_id, claimer_id)
  VALUES (p_item_id, p_claimer_id)
  RETURNING id INTO v_claim_id;

  -- Mark item as in negotiation
  UPDATE items SET status = 'in_negotiation', updated_at = now() WHERE id = p_item_id;

  -- Award point to item owner
  INSERT INTO user_profiles (user_id, points)
  VALUES (v_owner_id, 1)
  ON CONFLICT (user_id)
  DO UPDATE SET points = user_profiles.points + 1, updated_at = now();

  RETURN v_claim_id;
END;
$$;

-- Update cancel_claim: restore item to available
CREATE OR REPLACE FUNCTION public.cancel_claim(p_claim_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
BEGIN
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status = 'pending';
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  SELECT user_id INTO v_owner_id FROM items WHERE id = v_claim.item_id;

  IF p_user_id != v_claim.claimer_id AND p_user_id != v_owner_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  -- Cancel the claim
  UPDATE claims SET status = 'cancelled', updated_at = now() WHERE id = p_claim_id;

  -- Refund token to claimer
  UPDATE user_tokens
  SET balance = balance + 1, updated_at = now()
  WHERE user_id = v_claim.claimer_id;

  -- Remove point from owner
  UPDATE user_profiles
  SET points = GREATEST(points - 1, 0), updated_at = now()
  WHERE user_id = v_owner_id;

  -- Restore item to available
  UPDATE items SET status = 'available', updated_at = now() WHERE id = v_claim.item_id;
END;
$$;

-- Update confirm_pickup: mark item as claimed (removed from marketplace)
CREATE OR REPLACE FUNCTION public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_claim claims%ROWTYPE;
BEGIN
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status = 'pending';
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  IF p_user_id != v_claim.claimer_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  -- Complete the claim
  UPDATE claims SET status = 'completed', updated_at = now() WHERE id = p_claim_id;

  -- Mark item as claimed (removed from marketplace)
  UPDATE items SET status = 'claimed', updated_at = now() WHERE id = v_claim.item_id;
END;
$$;
