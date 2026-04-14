
-- Create user_profiles table for gamification
CREATE TABLE public.user_profiles (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  display_name text,
  city text,
  points integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view profiles" ON public.user_profiles
  FOR SELECT USING (true);

CREATE POLICY "Users can insert own profile" ON public.user_profiles
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile" ON public.user_profiles
  FOR UPDATE USING (auth.uid() = user_id);

-- Index for leaderboard queries by city
CREATE INDEX idx_user_profiles_city_points ON public.user_profiles (city, points DESC);

-- Update claim_item to award point to item owner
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
BEGIN
  -- Get item owner
  SELECT user_id INTO v_owner_id FROM items WHERE id = p_item_id;
  IF v_owner_id IS NULL THEN
    RAISE EXCEPTION 'item_not_found';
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

  -- Award point to item owner
  INSERT INTO user_profiles (user_id, points)
  VALUES (v_owner_id, 1)
  ON CONFLICT (user_id)
  DO UPDATE SET points = user_profiles.points + 1, updated_at = now();

  RETURN v_claim_id;
END;
$$;
