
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
  -- Get claim
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status = 'pending';
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  -- Get item owner
  SELECT user_id INTO v_owner_id FROM items WHERE id = v_claim.item_id;

  -- Check authorization: must be claimer or item owner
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
END;
$$;
