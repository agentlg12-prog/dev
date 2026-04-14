
CREATE OR REPLACE FUNCTION public.claim_item(p_item_id uuid, p_claimer_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance integer;
  v_claim_id uuid;
BEGIN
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

  RETURN v_claim_id;
END;
$$;
