-- Subscriptions table
CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  stripe_subscription_id text NOT NULL UNIQUE,
  stripe_customer_id text NOT NULL,
  product_id text NOT NULL,
  price_id text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean DEFAULT false,
  environment text NOT NULL DEFAULT 'sandbox',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_subscriptions_user_id ON public.subscriptions(user_id);
CREATE INDEX idx_subscriptions_stripe_id ON public.subscriptions(stripe_subscription_id);

ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own subscription"
  ON public.subscriptions FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Service role can manage subscriptions"
  ON public.subscriptions FOR ALL
  USING (auth.role() = 'service_role');

CREATE TRIGGER update_subscriptions_updated_at
BEFORE UPDATE ON public.subscriptions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Helper function
CREATE OR REPLACE FUNCTION public.has_active_subscription(user_uuid uuid, check_env text DEFAULT 'sandbox')
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.subscriptions
    WHERE user_id = user_uuid
    AND environment = check_env
    AND (
      (status IN ('active', 'trialing') AND (current_period_end IS NULL OR current_period_end > now()))
      OR (status = 'canceled' AND current_period_end > now())
    )
  );
$$;

-- Update claim_item to skip token deduction for subscribers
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
  v_existing_claim uuid;
  v_item_status text;
  v_is_subscriber boolean;
BEGIN
  SELECT user_id, status INTO v_owner_id, v_item_status FROM items WHERE id = p_item_id;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'item_not_found';
  END IF;

  IF v_item_status != 'available' THEN
    RAISE EXCEPTION 'item_not_available';
  END IF;

  SELECT id INTO v_existing_claim FROM claims 
  WHERE item_id = p_item_id AND status = 'pending' LIMIT 1;
  IF v_existing_claim IS NOT NULL THEN
    RAISE EXCEPTION 'item_already_claimed';
  END IF;

  -- Check subscription (try both envs to be safe)
  v_is_subscriber := public.has_active_subscription(p_claimer_id, 'sandbox')
                  OR public.has_active_subscription(p_claimer_id, 'live');

  IF NOT v_is_subscriber THEN
    SELECT balance INTO v_balance
    FROM user_tokens
    WHERE user_id = p_claimer_id
    FOR UPDATE;

    IF v_balance IS NULL OR v_balance < 1 THEN
      RAISE EXCEPTION 'insufficient_tokens';
    END IF;

    UPDATE user_tokens
    SET balance = balance - 1, updated_at = now()
    WHERE user_id = p_claimer_id;
  END IF;

  INSERT INTO claims (item_id, claimer_id)
  VALUES (p_item_id, p_claimer_id)
  RETURNING id INTO v_claim_id;

  UPDATE items SET status = 'in_negotiation', updated_at = now() WHERE id = p_item_id;

  RETURN v_claim_id;
END;
$$;

-- Update cancel_claim to skip refund for subscribers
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
BEGIN
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status = 'pending';
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  SELECT user_id INTO v_owner_id FROM items WHERE id = v_claim.item_id;

  IF p_user_id != v_claim.claimer_id AND p_user_id != v_owner_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  UPDATE claims SET status = 'cancelled', updated_at = now() WHERE id = p_claim_id;

  -- Only refund token if claimer is not a subscriber
  v_was_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                   OR public.has_active_subscription(v_claim.claimer_id, 'live');

  IF NOT v_was_subscriber THEN
    UPDATE user_tokens
    SET balance = balance + 1, updated_at = now()
    WHERE user_id = v_claim.claimer_id;
  END IF;

  IF p_user_id = v_owner_id THEN
    UPDATE items SET status = 'withdrawn', updated_at = now() WHERE id = v_claim.item_id;
  ELSE
    UPDATE items SET status = 'available', updated_at = now() WHERE id = v_claim.item_id;
  END IF;
END;
$$;