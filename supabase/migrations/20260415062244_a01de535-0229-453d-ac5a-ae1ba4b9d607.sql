
CREATE OR REPLACE FUNCTION public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_claim claims%ROWTYPE;
BEGIN
  -- Get claim
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status = 'pending';
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  -- Only claimer can confirm pickup
  IF p_user_id != v_claim.claimer_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  -- Complete the claim
  UPDATE claims SET status = 'completed', updated_at = now() WHERE id = p_claim_id;

  -- Mark item as claimed
  UPDATE items SET status = 'claimed', updated_at = now() WHERE id = v_claim.item_id;

  -- Cancel all other pending claims for this item and refund tokens
  UPDATE claims SET status = 'cancelled', updated_at = now()
  WHERE item_id = v_claim.item_id AND id != p_claim_id AND status = 'pending';

  -- Refund tokens for cancelled claims
  UPDATE user_tokens
  SET balance = balance + 1, updated_at = now()
  WHERE user_id IN (
    SELECT claimer_id FROM claims
    WHERE item_id = v_claim.item_id AND id != p_claim_id AND status = 'cancelled' AND updated_at = now()
  );
END;
$$;
