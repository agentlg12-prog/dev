-- Add country column to user_profiles
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS country text;

-- Update claim_item: remove +1 point to owner (now points only on publish/pickup)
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
  v_existing_claim uuid;
  v_item_status text;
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

  INSERT INTO claims (item_id, claimer_id)
  VALUES (p_item_id, p_claimer_id)
  RETURNING id INTO v_claim_id;

  UPDATE items SET status = 'in_negotiation', updated_at = now() WHERE id = p_item_id;

  RETURN v_claim_id;
END;
$function$;

-- Update cancel_claim: remove -1 point logic
CREATE OR REPLACE FUNCTION public.cancel_claim(p_claim_id uuid, p_user_id uuid)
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

  SELECT user_id INTO v_owner_id FROM items WHERE id = v_claim.item_id;

  IF p_user_id != v_claim.claimer_id AND p_user_id != v_owner_id THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  UPDATE claims SET status = 'cancelled', updated_at = now() WHERE id = p_claim_id;

  UPDATE user_tokens
  SET balance = balance + 1, updated_at = now()
  WHERE user_id = v_claim.claimer_id;

  IF p_user_id = v_owner_id THEN
    UPDATE items SET status = 'withdrawn', updated_at = now() WHERE id = v_claim.item_id;
  ELSE
    UPDATE items SET status = 'available', updated_at = now() WHERE id = v_claim.item_id;
  END IF;
END;
$function$;

-- Update confirm_pickup: award +100 points to item owner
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

  -- Award +100 points to item owner
  INSERT INTO user_profiles (user_id, points)
  VALUES (v_owner_id, 100)
  ON CONFLICT (user_id)
  DO UPDATE SET points = user_profiles.points + 100, updated_at = now();
END;
$function$;

-- Trigger function: award +10 points on item publish
CREATE OR REPLACE FUNCTION public.award_points_on_item_publish()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  INSERT INTO user_profiles (user_id, points)
  VALUES (NEW.user_id, 10)
  ON CONFLICT (user_id)
  DO UPDATE SET points = user_profiles.points + 10, updated_at = now();
  RETURN NEW;
END;
$function$;

DROP TRIGGER IF EXISTS items_award_publish_points ON public.items;
CREATE TRIGGER items_award_publish_points
AFTER INSERT ON public.items
FOR EACH ROW
EXECUTE FUNCTION public.award_points_on_item_publish();