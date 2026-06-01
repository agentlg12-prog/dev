-- ReToken: full schema migration (all 53 files concatenated in order)
-- Generated: Sun May 31 21:42:08 WEDT 2026


-- =====================================================================
-- FILE: 20260414063039_be0bf99c-4a46-40ea-81a0-2d46b5c1c294.sql
-- =====================================================================

-- Create items table
CREATE TABLE public.items (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  address TEXT,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available', 'claimed', 'completed', 'expired')),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can view available items"
  ON public.items FOR SELECT
  USING (true);

CREATE POLICY "Authenticated users can create items"
  ON public.items FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Owners can update their items"
  ON public.items FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Owners can delete their items"
  ON public.items FOR DELETE
  USING (auth.uid() = user_id);

-- Create claims table
CREATE TABLE public.claims (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  claimer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'rejected', 'expired')),
  expires_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT (now() + interval '3 days'),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.claims ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Claimers can view their own claims"
  ON public.claims FOR SELECT
  USING (auth.uid() = claimer_id);

CREATE POLICY "Item owners can view claims on their items"
  ON public.claims FOR SELECT
  USING (auth.uid() IN (SELECT user_id FROM public.items WHERE id = item_id));

CREATE POLICY "Authenticated users can create claims"
  ON public.claims FOR INSERT
  WITH CHECK (auth.uid() = claimer_id);

CREATE POLICY "Item owners can update claim status"
  ON public.claims FOR UPDATE
  USING (auth.uid() IN (SELECT user_id FROM public.items WHERE id = item_id));

-- Indexes
CREATE INDEX idx_items_status ON public.items(status);
CREATE INDEX idx_items_user_id ON public.items(user_id);
CREATE INDEX idx_claims_item_id ON public.claims(item_id);
CREATE INDEX idx_claims_claimer_id ON public.claims(claimer_id);

-- Updated_at trigger function
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_items_updated_at
  BEFORE UPDATE ON public.items
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE TRIGGER update_claims_updated_at
  BEFORE UPDATE ON public.claims
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Storage bucket for item images
INSERT INTO storage.buckets (id, name, public) VALUES ('item-images', 'item-images', true);

CREATE POLICY "Anyone can view item images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'item-images');

CREATE POLICY "Authenticated users can upload item images"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'item-images' AND auth.role() = 'authenticated');

CREATE POLICY "Users can delete their own item images"
  ON storage.objects FOR DELETE
  USING (bucket_id = 'item-images' AND auth.uid()::text = (storage.foldername(name))[1]);


-- =====================================================================
-- FILE: 20260414063048_445084f3-bba7-4cc6-8ab3-db1403a8755f.sql
-- =====================================================================

DROP POLICY "Anyone can view item images" ON storage.objects;

CREATE POLICY "Anyone can view item images"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'item-images' AND auth.role() = 'authenticated');


-- =====================================================================
-- FILE: 20260414065903_2268b907-7461-4dc0-bdd7-02afa52c33d3.sql
-- =====================================================================

ALTER TABLE public.items ADD COLUMN category text DEFAULT 'altro';


-- =====================================================================
-- FILE: 20260414100350_adba0e87-8fa5-4c99-8bae-282343bb67cf.sql
-- =====================================================================

-- Messages table for 1-to-1 claim chat
CREATE TABLE public.messages (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  claim_id UUID NOT NULL REFERENCES public.claims(id) ON DELETE CASCADE,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;

-- Only claim participants can read messages
CREATE POLICY "Claim participants can read messages"
ON public.messages FOR SELECT
USING (
  auth.uid() = sender_id
  OR auth.uid() IN (SELECT claimer_id FROM public.claims WHERE id = messages.claim_id)
  OR auth.uid() IN (SELECT i.user_id FROM public.items i JOIN public.claims c ON c.item_id = i.id WHERE c.id = messages.claim_id)
);

-- Only claim participants can send messages
CREATE POLICY "Claim participants can send messages"
ON public.messages FOR INSERT
WITH CHECK (
  auth.uid() = sender_id
  AND (
    auth.uid() IN (SELECT claimer_id FROM public.claims WHERE id = claim_id AND status = 'pending')
    OR auth.uid() IN (SELECT i.user_id FROM public.items i JOIN public.claims c ON c.item_id = i.id WHERE c.id = claim_id AND c.status = 'pending')
  )
);

-- Enable realtime for messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- Item Q&A table (anonymous questions, owner answers)
CREATE TABLE public.item_questions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  answer TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  answered_at TIMESTAMP WITH TIME ZONE
);

ALTER TABLE public.item_questions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can read questions"
ON public.item_questions FOR SELECT
USING (true);

CREATE POLICY "Anyone authenticated can ask questions"
ON public.item_questions FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

CREATE POLICY "Item owners can answer questions"
ON public.item_questions FOR UPDATE
USING (
  auth.uid() IN (SELECT user_id FROM public.items WHERE id = item_questions.item_id)
);

-- Item likes table
CREATE TABLE public.item_likes (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  item_id UUID NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  user_id UUID NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE(item_id, user_id)
);

ALTER TABLE public.item_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can see likes"
ON public.item_likes FOR SELECT
USING (true);

CREATE POLICY "Authenticated users can like"
ON public.item_likes FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can unlike"
ON public.item_likes FOR DELETE
USING (auth.uid() = user_id);

-- Add indexes
CREATE INDEX idx_messages_claim_id ON public.messages(claim_id);
CREATE INDEX idx_item_questions_item_id ON public.item_questions(item_id);
CREATE INDEX idx_item_likes_item_id ON public.item_likes(item_id);
CREATE INDEX idx_item_likes_user_id ON public.item_likes(user_id);


-- =====================================================================
-- FILE: 20260414102036_06df041c-1dce-43ce-9162-583b641589e7.sql
-- =====================================================================

CREATE TABLE public.user_tokens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL UNIQUE,
  balance INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.user_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own token balance"
ON public.user_tokens FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can insert their own token balance"
ON public.user_tokens FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update their own token balance"
ON public.user_tokens FOR UPDATE
USING (auth.uid() = user_id);

CREATE TRIGGER update_user_tokens_updated_at
BEFORE UPDATE ON public.user_tokens
FOR EACH ROW
EXECUTE FUNCTION public.update_updated_at_column();


-- =====================================================================
-- FILE: 20260414192641_80556ba7-6090-4f14-bbe4-cf1f84ef6a69.sql
-- =====================================================================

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


-- =====================================================================
-- FILE: 20260414222051_6d263f67-3c1e-4781-8970-cbad36fe3e98.sql
-- =====================================================================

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


-- =====================================================================
-- FILE: 20260415061026_760a0490-5e6e-409b-b144-0404a6e164ae.sql
-- =====================================================================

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


-- =====================================================================
-- FILE: 20260415062244_a01de535-0229-453d-ac5a-ae1ba4b9d607.sql
-- =====================================================================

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


-- =====================================================================
-- FILE: 20260415062812_a69a7673-f939-489a-955c-164e03ac2433.sql
-- =====================================================================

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


-- =====================================================================
-- FILE: 20260415064814_daafcf80-8dcc-4d42-866f-558a9b701c49.sql
-- =====================================================================
ALTER TABLE public.claims DROP CONSTRAINT claims_status_check;
ALTER TABLE public.claims ADD CONSTRAINT claims_status_check CHECK (status = ANY (ARRAY['pending'::text, 'accepted'::text, 'rejected'::text, 'expired'::text, 'cancelled'::text, 'completed'::text]));

-- =====================================================================
-- FILE: 20260415070430_66ade65c-c93d-44b5-b239-959b4b2c13a4.sql
-- =====================================================================
ALTER TABLE public.items DROP CONSTRAINT items_status_check;
ALTER TABLE public.items ADD CONSTRAINT items_status_check CHECK (status = ANY (ARRAY['available'::text, 'in_negotiation'::text, 'claimed'::text, 'completed'::text, 'expired'::text, 'cancelled'::text]));

-- =====================================================================
-- FILE: 20260417060539_4eadf418-5591-44e8-8582-0ae1ab6a0239.sql
-- =====================================================================

-- Notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  link TEXT,
  item_id UUID,
  claim_id UUID,
  actor_id UUID,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id) WHERE read = false;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
ON public.notifications FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
ON public.notifications FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notifications"
ON public.notifications FOR DELETE
USING (auth.uid() = user_id);

CREATE POLICY "Authenticated can create notifications"
ON public.notifications FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

-- Trigger: claim request
CREATE OR REPLACE FUNCTION public.notify_claim_request()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_title TEXT;
BEGIN
  SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = NEW.item_id;
  IF v_owner IS NOT NULL AND v_owner <> NEW.claimer_id THEN
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
    VALUES (v_owner, 'claim_request', 'Nuova richiesta di ritiro per "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id, NEW.id, NEW.claimer_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_claim_request
AFTER INSERT ON public.claims
FOR EACH ROW EXECUTE FUNCTION public.notify_claim_request();

-- Trigger: like received
CREATE OR REPLACE FUNCTION public.notify_like_received()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_title TEXT;
BEGIN
  SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = NEW.item_id;
  IF v_owner IS NOT NULL AND v_owner <> NEW.user_id THEN
    INSERT INTO notifications (user_id, type, content, link, item_id, actor_id)
    VALUES (v_owner, 'like_received', 'Nuovo mi piace su "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id, NEW.user_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_like_received
AFTER INSERT ON public.item_likes
FOR EACH ROW EXECUTE FUNCTION public.notify_like_received();

-- Trigger: public question
CREATE OR REPLACE FUNCTION public.notify_public_question()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_title TEXT;
BEGIN
  SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = NEW.item_id;
  IF v_owner IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, content, link, item_id)
    VALUES (v_owner, 'public_question', 'Nuova domanda su "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_public_question
AFTER INSERT ON public.item_questions
FOR EACH ROW EXECUTE FUNCTION public.notify_public_question();

-- Trigger: private message
CREATE OR REPLACE FUNCTION public.notify_private_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_claimer UUID; v_title TEXT; v_recipient UUID;
BEGIN
  SELECT i.user_id, c.claimer_id, i.title
    INTO v_owner, v_claimer, v_title
  FROM claims c JOIN items i ON i.id = c.item_id
  WHERE c.id = NEW.claim_id;

  v_recipient := CASE WHEN NEW.sender_id = v_owner THEN v_claimer ELSE v_owner END;

  IF v_recipient IS NOT NULL AND v_recipient <> NEW.sender_id THEN
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
    VALUES (v_recipient, 'private_message', 'Nuovo messaggio su "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id, NEW.claim_id, NEW.sender_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_private_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_private_message();


-- =====================================================================
-- FILE: 20260418102103_6a5a1da0-6604-422d-9255-a93ebefe1656.sql
-- =====================================================================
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

-- =====================================================================
-- FILE: 20260418103438_6091bf1c-4bba-4e7c-91af-dc8268805dbb.sql
-- =====================================================================
ALTER TABLE public.user_profiles DROP COLUMN IF EXISTS city;

-- =====================================================================
-- FILE: 20260418111900_c7784c09-1e53-41db-b605-fd2891c8e36c.sql
-- =====================================================================
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS image_urls text[];

UPDATE public.items
SET image_urls = ARRAY[image_url]
WHERE image_url IS NOT NULL AND (image_urls IS NULL OR array_length(image_urls, 1) IS NULL);

-- =====================================================================
-- FILE: 20260421093240_f6128816-d1c7-40f7-a389-e85f66cdee49.sql
-- =====================================================================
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

-- =====================================================================
-- FILE: 20260421094244_9b2c53bb-dfab-4145-a1f4-025f56a272d6.sql
-- =====================================================================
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

-- =====================================================================
-- FILE: 20260426211339_50a377b5-f1e2-4755-88da-7d1d0fb5e40d.sql
-- =====================================================================
-- Table for WebRTC signaling messages (offer/answer/ICE candidates) per claim
CREATE TABLE public.call_signals (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  claim_id UUID NOT NULL,
  sender_id UUID NOT NULL,
  recipient_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('offer','answer','ice','hangup','ringing','reject')),
  payload JSONB,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_call_signals_recipient ON public.call_signals (recipient_id, created_at DESC);
CREATE INDEX idx_call_signals_claim ON public.call_signals (claim_id, created_at DESC);

ALTER TABLE public.call_signals ENABLE ROW LEVEL SECURITY;

-- Only the two participants of a claim (claimer + item owner) can use signaling for that claim
CREATE POLICY "Participants can send signals"
ON public.call_signals
FOR INSERT
WITH CHECK (
  auth.uid() = sender_id
  AND (
    auth.uid() IN (SELECT claimer_id FROM claims WHERE id = call_signals.claim_id AND status = 'pending')
    OR auth.uid() IN (
      SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id
      WHERE c.id = call_signals.claim_id AND c.status = 'pending'
    )
  )
  AND (
    recipient_id IN (SELECT claimer_id FROM claims WHERE id = call_signals.claim_id)
    OR recipient_id IN (
      SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id
      WHERE c.id = call_signals.claim_id
    )
  )
);

CREATE POLICY "Participants can read their signals"
ON public.call_signals
FOR SELECT
USING (auth.uid() = recipient_id OR auth.uid() = sender_id);

CREATE POLICY "Participants can delete their signals"
ON public.call_signals
FOR DELETE
USING (auth.uid() = sender_id OR auth.uid() = recipient_id);

-- Enable realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.call_signals;
ALTER TABLE public.call_signals REPLICA IDENTITY FULL;

-- =====================================================================
-- FILE: 20260426212612_e12301a9-65e9-4c3c-b043-0a6be282306d.sql
-- =====================================================================
-- Table to track call blocks per claim
CREATE TABLE public.call_blocks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  claim_id uuid NOT NULL,
  blocker_id uuid NOT NULL,
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (claim_id, blocker_id, blocked_id)
);

ALTER TABLE public.call_blocks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Participants can view blocks on their claim"
ON public.call_blocks FOR SELECT
USING (
  auth.uid() = blocker_id OR auth.uid() = blocked_id
);

CREATE POLICY "Participants can create blocks for their claim"
ON public.call_blocks FOR INSERT
WITH CHECK (
  auth.uid() = blocker_id AND (
    auth.uid() IN (SELECT claimer_id FROM claims WHERE id = call_blocks.claim_id)
    OR auth.uid() IN (SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id WHERE c.id = call_blocks.claim_id)
  )
);

CREATE POLICY "Blockers can remove their blocks"
ON public.call_blocks FOR DELETE
USING (auth.uid() = blocker_id);

CREATE INDEX idx_call_blocks_claim ON public.call_blocks(claim_id);


-- =====================================================================
-- FILE: 20260427204153_a8862c28-2cbc-494b-8976-13006fdc456a.sql
-- =====================================================================
-- Add avatar_url column to user_profiles
ALTER TABLE public.user_profiles
ADD COLUMN IF NOT EXISTS avatar_url text;

-- Create avatars bucket (public)
INSERT INTO storage.buckets (id, name, public)
VALUES ('avatars', 'avatars', true)
ON CONFLICT (id) DO NOTHING;

-- RLS policies for avatars bucket
CREATE POLICY "Avatar images are publicly accessible"
ON storage.objects FOR SELECT
USING (bucket_id = 'avatars');

CREATE POLICY "Users can upload their own avatar"
ON storage.objects FOR INSERT
WITH CHECK (
  bucket_id = 'avatars'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can update their own avatar"
ON storage.objects FOR UPDATE
USING (
  bucket_id = 'avatars'
  AND auth.uid()::text = (storage.foldername(name))[1]
);

CREATE POLICY "Users can delete their own avatar"
ON storage.objects FOR DELETE
USING (
  bucket_id = 'avatars'
  AND auth.uid()::text = (storage.foldername(name))[1]
);


-- =====================================================================
-- FILE: 20260427205927_96cb8264-699b-4194-ada5-8c0e58c1fcb0.sql
-- =====================================================================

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


-- =====================================================================
-- FILE: 20260428203228_364f5af9-6cc7-483e-9142-917f6dae73fe.sql
-- =====================================================================
CREATE TABLE public.moderation_decisions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  item_id UUID,
  allowed BOOLEAN NOT NULL,
  category TEXT,
  reason TEXT,
  title TEXT,
  description TEXT,
  item_category TEXT,
  image_count INTEGER NOT NULL DEFAULT 0,
  model TEXT,
  degraded BOOLEAN NOT NULL DEFAULT false,
  latency_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_moderation_decisions_user ON public.moderation_decisions(user_id, created_at DESC);
CREATE INDEX idx_moderation_decisions_allowed ON public.moderation_decisions(allowed, created_at DESC);
CREATE INDEX idx_moderation_decisions_category ON public.moderation_decisions(category) WHERE allowed = false;

ALTER TABLE public.moderation_decisions ENABLE ROW LEVEL SECURITY;

-- Users can view their own moderation history
CREATE POLICY "Users can view own moderation decisions"
ON public.moderation_decisions
FOR SELECT
USING (auth.uid() = user_id);

-- Only the edge function (service role) writes decisions; no client INSERT/UPDATE/DELETE policies needed.
CREATE POLICY "Service role manages moderation decisions"
ON public.moderation_decisions
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

-- =====================================================================
-- FILE: 20260428203321_2ac2e3f3-ce7e-4716-8bdc-b376db21ae89.sql
-- =====================================================================
CREATE POLICY "Users can attach own item to own decision"
ON public.moderation_decisions
FOR UPDATE
USING (auth.uid() = user_id AND item_id IS NULL)
WITH CHECK (auth.uid() = user_id);

-- =====================================================================
-- FILE: 20260429075239_bfdd980a-b354-47d8-97a7-b1d0d557d4bf.sql
-- =====================================================================
-- 1) Admin role infrastructure
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users can view own roles"
ON public.user_roles FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage roles"
ON public.user_roles FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2) Message moderation decisions (chat pubblica + privata)
CREATE TABLE IF NOT EXISTS public.message_moderation_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  surface text NOT NULL CHECK (surface IN ('public_question', 'public_answer', 'private_chat')),
  filter_kind text NOT NULL CHECK (filter_kind IN ('contact', 'inappropriate')),
  reason text,
  content_snippet text,
  item_id uuid,
  claim_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.message_moderation_decisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own message decisions"
ON public.message_moderation_decisions FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Service role manages message decisions"
ON public.message_moderation_decisions FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_msg_mod_user ON public.message_moderation_decisions(user_id, created_at DESC);

-- 3) Unified appeals table (works for both item & message decisions)
CREATE TABLE IF NOT EXISTS public.moderation_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  decision_kind text NOT NULL CHECK (decision_kind IN ('item', 'message')),
  decision_id uuid NOT NULL,
  user_message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id uuid,
  reviewer_note text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.moderation_appeals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own appeals"
ON public.moderation_appeals FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users create own appeals"
ON public.moderation_appeals FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins update appeals"
ON public.moderation_appeals FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_appeals_user ON public.moderation_appeals(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_appeals_status ON public.moderation_appeals(status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_appeals_unique_decision
  ON public.moderation_appeals(decision_kind, decision_id, user_id);

CREATE TRIGGER update_appeals_updated_at
BEFORE UPDATE ON public.moderation_appeals
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =====================================================================
-- FILE: 20260502152026_3dbbe9ac-17b2-410f-b4ce-78b4ddd03fec.sql
-- =====================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE public.item_questions;
ALTER TABLE public.item_questions REPLICA IDENTITY FULL;

-- =====================================================================
-- FILE: 20260502161117_7f4c7ee6-dcdb-4954-a3d6-86e17215a3c6.sql
-- =====================================================================
ALTER TABLE public.item_likes REPLICA IDENTITY FULL;
ALTER PUBLICATION supabase_realtime ADD TABLE public.item_likes;

-- =====================================================================
-- FILE: 20260502161543_d9d3eb42-78d3-4227-9741-e10a9072fd9e.sql
-- =====================================================================
DROP POLICY IF EXISTS "Authenticated users can like" ON public.item_likes;
CREATE POLICY "Authenticated users can like"
ON public.item_likes
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND auth.uid() <> (SELECT i.user_id FROM public.items i WHERE i.id = item_likes.item_id)
);

-- =====================================================================
-- FILE: 20260506205149_f1bca0de-f427-409b-84dd-326272a18796.sql
-- =====================================================================

-- Device tokens table
CREATE TABLE public.device_tokens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios','android','web')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);

CREATE INDEX idx_device_tokens_user ON public.device_tokens(user_id);

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own device tokens" ON public.device_tokens
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own device tokens" ON public.device_tokens
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own device tokens" ON public.device_tokens
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own device tokens" ON public.device_tokens
  FOR DELETE USING (auth.uid() = user_id);

-- Enable pg_net for async HTTP from triggers
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Trigger function: call edge function on new notification
CREATE OR REPLACE FUNCTION public.dispatch_push_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_url TEXT;
  v_anon TEXT;
BEGIN
  v_url := 'https://iwgmannkhgmccnsmttqo.supabase.co/functions/v1/send-push-notification';
  v_anon := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3Z21hbm5raGdtY2Nuc210dHFvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxMjAwNjgsImV4cCI6MjA5MTY5NjA2OH0.Q-uUlDDtu8b-hrW4ppWwXJgCjZC2SW4bPkxZvA_JC4Y';
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_anon),
    body := jsonb_build_object(
      'notification_id', NEW.id,
      'user_id', NEW.user_id,
      'type', NEW.type,
      'content', NEW.content,
      'link', NEW.link
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_dispatch_push
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.dispatch_push_notification();


-- =====================================================================
-- FILE: 20260511175329_email_infra.sql
-- =====================================================================
-- Email infrastructure
-- Creates the queue system, send log, send state, suppression, and unsubscribe
-- tables used by both auth and transactional emails.

-- Extensions required for queue processing
CREATE EXTENSION IF NOT EXISTS pg_net SCHEMA extensions;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    CREATE EXTENSION pg_cron;
  END IF;
END $$;
CREATE EXTENSION IF NOT EXISTS supabase_vault;
CREATE EXTENSION IF NOT EXISTS pgmq;

-- Create email queues (auth = high priority, transactional = normal)
-- Wrapped in DO blocks to handle "queue already exists" errors idempotently.
DO $$ BEGIN PERFORM pgmq.create('auth_emails'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM pgmq.create('transactional_emails'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Dead-letter queues for messages that exceed max retries
DO $$ BEGIN PERFORM pgmq.create('auth_emails_dlq'); EXCEPTION WHEN OTHERS THEN NULL; END $$;
DO $$ BEGIN PERFORM pgmq.create('transactional_emails_dlq'); EXCEPTION WHEN OTHERS THEN NULL; END $$;

-- Email send log table (audit trail for all send attempts)
-- UPDATE is allowed for the service role so the suppression edge function
-- can update a log record's status when a bounce/complaint/unsubscribe occurs.
CREATE TABLE IF NOT EXISTS public.email_send_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id TEXT,
  template_name TEXT NOT NULL,
  recipient_email TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq')),
  error_message TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.email_send_log ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read send log"
    ON public.email_send_log FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert send log"
    ON public.email_send_log FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can update send log"
    ON public.email_send_log FOR UPDATE
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_email_send_log_created ON public.email_send_log(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_email_send_log_recipient ON public.email_send_log(recipient_email);

-- Backfill: add message_id column to existing tables that predate this migration
DO $$ BEGIN
  ALTER TABLE public.email_send_log ADD COLUMN message_id TEXT;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_email_send_log_message ON public.email_send_log(message_id);

-- Prevent duplicate sends: only one 'sent' row per message_id.
-- If VT expires and another worker picks up the same message, the pre-send
-- check catches it. This index is a DB-level safety net for race conditions.
CREATE UNIQUE INDEX IF NOT EXISTS idx_email_send_log_message_sent_unique
  ON public.email_send_log(message_id) WHERE status = 'sent';

-- Backfill: update status CHECK constraint for existing tables that predate new statuses
DO $$ BEGIN
  ALTER TABLE public.email_send_log DROP CONSTRAINT IF EXISTS email_send_log_status_check;
  ALTER TABLE public.email_send_log ADD CONSTRAINT email_send_log_status_check
    CHECK (status IN ('pending', 'sent', 'suppressed', 'failed', 'bounced', 'complained', 'dlq'));
END $$;

-- Rate-limit state and queue config (single row, tracks Retry-After cooldown + throughput settings)
CREATE TABLE IF NOT EXISTS public.email_send_state (
  id INT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  retry_after_until TIMESTAMPTZ,
  batch_size INTEGER NOT NULL DEFAULT 10,
  send_delay_ms INTEGER NOT NULL DEFAULT 200,
  auth_email_ttl_minutes INTEGER NOT NULL DEFAULT 15,
  transactional_email_ttl_minutes INTEGER NOT NULL DEFAULT 60,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.email_send_state (id) VALUES (1) ON CONFLICT DO NOTHING;

-- Backfill: add config columns to existing tables that predate this migration
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN batch_size INTEGER NOT NULL DEFAULT 10;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN send_delay_ms INTEGER NOT NULL DEFAULT 200;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN auth_email_ttl_minutes INTEGER NOT NULL DEFAULT 15;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE public.email_send_state ADD COLUMN transactional_email_ttl_minutes INTEGER NOT NULL DEFAULT 60;
EXCEPTION WHEN duplicate_column THEN NULL;
END $$;

ALTER TABLE public.email_send_state ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can manage send state"
    ON public.email_send_state FOR ALL
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- RPC wrappers so Edge Functions can interact with pgmq via supabase.rpc()
-- (PostgREST only exposes functions in the public schema; pgmq functions are in the pgmq schema)
-- All wrappers auto-create the queue on undefined_table (42P01) so emails
-- are never lost if the queue was dropped (extension upgrade, restore, etc.).
CREATE OR REPLACE FUNCTION public.enqueue_email(queue_name TEXT, payload JSONB)
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN pgmq.send(queue_name, payload);
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN pgmq.send(queue_name, payload);
END;
$$;

CREATE OR REPLACE FUNCTION public.read_email_batch(queue_name TEXT, batch_size INT, vt INT)
RETURNS TABLE(msg_id BIGINT, read_ct INT, message JSONB)
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY SELECT r.msg_id, r.read_ct, r.message FROM pgmq.read(queue_name, vt, batch_size) r;
EXCEPTION WHEN undefined_table THEN
  PERFORM pgmq.create(queue_name);
  RETURN;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_email(queue_name TEXT, message_id BIGINT)
RETURNS BOOLEAN
LANGUAGE plpgsql SECURITY DEFINER
AS $$
BEGIN
  RETURN pgmq.delete(queue_name, message_id);
EXCEPTION WHEN undefined_table THEN
  RETURN FALSE;
END;
$$;

CREATE OR REPLACE FUNCTION public.move_to_dlq(
  source_queue TEXT, dlq_name TEXT, message_id BIGINT, payload JSONB
)
RETURNS BIGINT
LANGUAGE plpgsql SECURITY DEFINER
AS $$
DECLARE new_id BIGINT;
BEGIN
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  PERFORM pgmq.delete(source_queue, message_id);
  RETURN new_id;
EXCEPTION WHEN undefined_table THEN
  BEGIN
    PERFORM pgmq.create(dlq_name);
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  SELECT pgmq.send(dlq_name, payload) INTO new_id;
  BEGIN
    PERFORM pgmq.delete(source_queue, message_id);
  EXCEPTION WHEN undefined_table THEN
    NULL;
  END;
  RETURN new_id;
END;
$$;

-- Restrict queue RPC wrappers to service_role only (SECURITY DEFINER runs as owner,
-- so without this any authenticated user could manipulate the email queues)
REVOKE EXECUTE ON FUNCTION public.enqueue_email(TEXT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.enqueue_email(TEXT, JSONB) TO service_role;

REVOKE EXECUTE ON FUNCTION public.read_email_batch(TEXT, INT, INT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.read_email_batch(TEXT, INT, INT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.delete_email(TEXT, BIGINT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_email(TEXT, BIGINT) TO service_role;

REVOKE EXECUTE ON FUNCTION public.move_to_dlq(TEXT, TEXT, BIGINT, JSONB) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.move_to_dlq(TEXT, TEXT, BIGINT, JSONB) TO service_role;

-- Suppressed emails table (tracks unsubscribes, bounces, complaints)
-- Append-only: no DELETE or UPDATE policies to prevent bypassing suppression.
CREATE TABLE IF NOT EXISTS public.suppressed_emails (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribe', 'bounce', 'complaint')),
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(email)
);

ALTER TABLE public.suppressed_emails ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read suppressed emails"
    ON public.suppressed_emails FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert suppressed emails"
    ON public.suppressed_emails FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_suppressed_emails_email ON public.suppressed_emails(email);

-- Email unsubscribe tokens table (one token per email address for unsubscribe links)
-- No DELETE policy to prevent removing tokens. UPDATE allowed only to mark tokens as used.
CREATE TABLE IF NOT EXISTS public.email_unsubscribe_tokens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  token TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  used_at TIMESTAMPTZ
);

ALTER TABLE public.email_unsubscribe_tokens ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Service role can read tokens"
    ON public.email_unsubscribe_tokens FOR SELECT
    USING (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can insert tokens"
    ON public.email_unsubscribe_tokens FOR INSERT
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE POLICY "Service role can mark tokens as used"
    ON public.email_unsubscribe_tokens FOR UPDATE
    USING (auth.role() = 'service_role')
    WITH CHECK (auth.role() = 'service_role');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE INDEX IF NOT EXISTS idx_unsubscribe_tokens_token ON public.email_unsubscribe_tokens(token);

-- ============================================================
-- POST-MIGRATION STEPS (applied dynamically by setup_email_infra)
-- These steps contain project-specific secrets and URLs and
-- cannot be expressed as static SQL. They are applied via the
-- Supabase Management API (ExecuteSQL) each time the tool runs.
-- ============================================================
--
-- 1. VAULT SECRET
--    Stores (or updates) the Supabase service_role key in
--    vault as 'email_queue_service_role_key'.
--    Uses vault.create_secret / vault.update_secret (upsert).
--    To revert: DELETE FROM vault.secrets WHERE name = 'email_queue_service_role_key';
--
-- 2. CRON JOB (pg_cron)
--    Creates job 'process-email-queue' with a 5-second interval.
--    The job checks:
--      a) rate-limit cooldown (email_send_state.retry_after_until)
--      b) whether auth_emails or transactional_emails queues have messages
--    If conditions are met, it calls the process-email-queue Edge Function
--    via net.http_post using the vault-stored service_role key.
--    To revert: SELECT cron.unschedule('process-email-queue');


-- =====================================================================
-- FILE: 20260515172313_8b0a1171-8231-46fa-8c50-2d22fc8f19a9.sql
-- =====================================================================

-- Function: expire pending claims past their deadline
CREATE OR REPLACE FUNCTION public.expire_pending_claims()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  r RECORD;
  v_owner uuid;
  v_title text;
  v_was_subscriber boolean;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT id, item_id, claimer_id
    FROM claims
    WHERE status = 'pending' AND expires_at < now()
  LOOP
    SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = r.item_id;

    -- Mark the claim failed
    UPDATE claims
       SET status = 'cancelled',
           cancelled_by = v_owner,
           cancellation_reason = 'owner_no_response',
           updated_at = now()
     WHERE id = r.id;

    -- Refund the token if claimer is not premium
    v_was_subscriber := public.has_active_subscription(r.claimer_id, 'sandbox')
                     OR public.has_active_subscription(r.claimer_id, 'live');
    IF NOT v_was_subscriber THEN
      UPDATE user_tokens
         SET balance = balance + 1, updated_at = now()
       WHERE user_id = r.claimer_id;
    END IF;

    -- Cancel queued claims for this item (no token refund: queue is premium only and free)
    UPDATE claims
       SET status = 'cancelled',
           cancellation_reason = 'queue_clear',
           updated_at = now()
     WHERE item_id = r.item_id AND status = 'queued';

    -- Mark item as pickup_failed (removes from public store)
    UPDATE items SET status = 'pickup_failed', updated_at = now() WHERE id = r.item_id;

    -- Notify claimer
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
    VALUES (
      r.claimer_id,
      'pickup_expired_claimer',
      'Il proprietario non ha risposto in tempo per "' || v_title || '". Il tuo token è stato rimborsato.',
      '/item/' || r.item_id,
      r.item_id,
      r.id,
      v_owner
    );

    -- Notify owner
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id)
    VALUES (
      v_owner,
      'pickup_expired_owner',
      'Non hai risposto in tempo alla richiesta di ritiro per "' || v_title || '". Il ritiro è fallito.',
      '/profile?tab=items',
      r.item_id,
      r.id
    );

    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

-- Function: owner republishes a pickup-failed item
CREATE OR REPLACE FUNCTION public.republish_item(p_item_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_owner uuid;
  v_status text;
BEGIN
  SELECT user_id, status INTO v_owner, v_status FROM items WHERE id = p_item_id;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'item_not_found';
  END IF;
  IF v_owner <> auth.uid() THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF v_status NOT IN ('pickup_failed', 'withdrawn') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;
  UPDATE items SET status = 'available', updated_at = now() WHERE id = p_item_id;
END;
$$;

-- Enable required extensions for scheduling
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- Schedule expiration sweep every 5 minutes
DO $$
BEGIN
  PERFORM cron.unschedule('expire-pending-claims');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

SELECT cron.schedule(
  'expire-pending-claims',
  '*/5 * * * *',
  $$ SELECT public.expire_pending_claims(); $$
);


-- =====================================================================
-- FILE: 20260515173047_fb304fcc-4aa4-470c-9e97-e0d3abf73857.sql
-- =====================================================================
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
  SELECT * INTO v_claim FROM claims WHERE id = p_claim_id AND status IN ('pending', 'queued');
  IF v_claim.id IS NULL THEN
    RAISE EXCEPTION 'claim_not_found';
  END IF;

  SELECT user_id, title INTO v_owner_id, v_title FROM items WHERE id = v_claim.item_id;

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
    -- Owner changed their mind: same consequences as failed pickup
    UPDATE claims
       SET status = 'cancelled',
           cancelled_by = p_user_id,
           cancellation_reason = 'queue_clear',
           updated_at = now()
     WHERE item_id = v_claim.item_id AND status = 'queued';

    UPDATE items SET status = 'pickup_failed', updated_at = now() WHERE id = v_claim.item_id;

    -- Notify claimer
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

    -- Notify owner (recall)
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
    -- Claimer cancelled: try to promote next from queue
    v_promoted := public.promote_next_claim(v_claim.item_id);
    IF v_promoted IS NULL THEN
      UPDATE items SET status = 'available', updated_at = now() WHERE id = v_claim.item_id;
    END IF;
  END IF;
END;
$function$;

-- =====================================================================
-- FILE: 20260515183058_d0ce28ab-281c-47a9-88e0-ba9ffd01585b.sql
-- =====================================================================

CREATE OR REPLACE FUNCTION public.clear_claim_expiry_on_owner_reply()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
BEGIN
  SELECT i.user_id INTO v_owner
  FROM claims c
  JOIN items i ON i.id = c.item_id
  WHERE c.id = NEW.claim_id;

  IF v_owner IS NOT NULL AND NEW.sender_id = v_owner THEN
    UPDATE claims
       SET expires_at = NULL, updated_at = now()
     WHERE id = NEW.claim_id
       AND status = 'pending'
       AND expires_at IS NOT NULL;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clear_claim_expiry_on_owner_reply ON public.messages;
CREATE TRIGGER trg_clear_claim_expiry_on_owner_reply
AFTER INSERT ON public.messages
FOR EACH ROW
EXECUTE FUNCTION public.clear_claim_expiry_on_owner_reply();


-- =====================================================================
-- FILE: 20260515190713_de33598e-d5f4-4057-8279-01af06f8015a.sql
-- =====================================================================
ALTER TABLE public.claims
ALTER COLUMN expires_at DROP NOT NULL;

-- =====================================================================
-- FILE: 20260515191117_221ad648-52c9-4040-b450-4d4a20774872.sql
-- =====================================================================
ALTER TABLE public.items DROP CONSTRAINT items_status_check;
ALTER TABLE public.items ADD CONSTRAINT items_status_check CHECK (status = ANY (ARRAY['available'::text, 'in_negotiation'::text, 'claimed'::text, 'completed'::text, 'expired'::text, 'cancelled'::text, 'pickup_failed'::text, 'withdrawn'::text]));

-- =====================================================================
-- FILE: 20260517052551_6a128ea2-2201-4c77-bbec-708bd56ec703.sql
-- =====================================================================
ALTER TABLE public.item_questions ADD COLUMN IF NOT EXISTS asker_id uuid;

CREATE INDEX IF NOT EXISTS idx_item_questions_asker_created
  ON public.item_questions (asker_id, created_at DESC);

DROP POLICY IF EXISTS "Anyone authenticated can ask questions" ON public.item_questions;

CREATE POLICY "Anyone authenticated can ask questions"
ON public.item_questions
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = asker_id);

-- =====================================================================
-- FILE: 20260518050549_93f1d2b8-de01-437e-a754-a8297d2ebe71.sql
-- =====================================================================

-- Admin SELECT policies
CREATE POLICY "Admins can view all items" ON public.items
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all claims" ON public.claims
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all notifications" ON public.notifications
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all moderation decisions" ON public.moderation_decisions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- message_moderation_decisions already has admin via existing "users view own" policy

-- KPI dashboard
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_kpis()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT jsonb_build_object(
    'users_total', (SELECT count(*) FROM user_profiles),
    'users_new_7d', (SELECT count(*) FROM user_profiles WHERE created_at > now() - interval '7 days'),
    'users_new_30d', (SELECT count(*) FROM user_profiles WHERE created_at > now() - interval '30 days'),
    'items_total', (SELECT count(*) FROM items),
    'items_available', (SELECT count(*) FROM items WHERE status = 'available'),
    'items_in_negotiation', (SELECT count(*) FROM items WHERE status = 'in_negotiation'),
    'items_claimed', (SELECT count(*) FROM items WHERE status = 'claimed'),
    'items_withdrawn', (SELECT count(*) FROM items WHERE status = 'withdrawn'),
    'items_pickup_failed', (SELECT count(*) FROM items WHERE status = 'pickup_failed'),
    'claims_pending', (SELECT count(*) FROM claims WHERE status = 'pending'),
    'claims_queued', (SELECT count(*) FROM claims WHERE status = 'queued'),
    'claims_completed', (SELECT count(*) FROM claims WHERE status = 'completed'),
    'claims_cancelled', (SELECT count(*) FROM claims WHERE status = 'cancelled'),
    'appeals_pending', (SELECT count(*) FROM moderation_appeals WHERE status = 'pending'),
    'items_blocked_7d', (SELECT count(*) FROM moderation_decisions WHERE allowed = false AND created_at > now() - interval '7 days'),
    'messages_blocked_7d', (SELECT count(*) FROM message_moderation_decisions WHERE created_at > now() - interval '7 days')
  ) INTO r;

  RETURN r;
END;
$$;

-- Daily signups and items
CREATE OR REPLACE FUNCTION public.get_admin_daily_stats(p_days int DEFAULT 30)
RETURNS TABLE(day date, signups int, items_published int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  RETURN QUERY
  WITH d AS (
    SELECT generate_series(
      (now() - (p_days || ' days')::interval)::date,
      now()::date,
      '1 day'::interval
    )::date AS day
  )
  SELECT
    d.day,
    COALESCE((SELECT count(*)::int FROM user_profiles up WHERE up.created_at::date = d.day), 0) AS signups,
    COALESCE((SELECT count(*)::int FROM items i WHERE i.created_at::date = d.day), 0) AS items_published
  FROM d
  ORDER BY d.day;
END;
$$;

-- Message moderation breakdown by filter_kind
CREATE OR REPLACE FUNCTION public.get_admin_message_block_stats(p_days int DEFAULT 30)
RETURNS TABLE(filter_kind text, surface text, total int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  RETURN QUERY
  SELECT m.filter_kind, m.surface, count(*)::int AS total
  FROM message_moderation_decisions m
  WHERE m.created_at > now() - (p_days || ' days')::interval
  GROUP BY m.filter_kind, m.surface
  ORDER BY total DESC;
END;
$$;

-- Paginated user stats
CREATE OR REPLACE FUNCTION public.get_admin_user_stats(p_limit int DEFAULT 50, p_offset int DEFAULT 0, p_search text DEFAULT NULL)
RETURNS TABLE(
  user_id uuid,
  display_name text,
  avatar_url text,
  country text,
  points int,
  created_at timestamptz,
  is_admin boolean,
  items_published int,
  claims_completed int,
  claims_failed int,
  items_blocked int,
  messages_blocked int,
  total_count int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT count(*)::int INTO v_total FROM user_profiles up
  WHERE p_search IS NULL OR up.display_name ILIKE '%' || p_search || '%';

  RETURN QUERY
  SELECT
    up.user_id,
    up.display_name,
    up.avatar_url,
    up.country,
    up.points,
    up.created_at,
    public.has_role(up.user_id, 'admin') AS is_admin,
    COALESCE((SELECT count(*)::int FROM items i WHERE i.user_id = up.user_id), 0),
    COALESCE((SELECT count(*)::int FROM claims c WHERE c.claimer_id = up.user_id AND c.status = 'completed'), 0),
    COALESCE((SELECT count(*)::int FROM claims c WHERE c.claimer_id = up.user_id AND c.status = 'cancelled' AND c.cancellation_reason = 'claimer_giveup'), 0),
    COALESCE((SELECT count(*)::int FROM moderation_decisions md WHERE md.user_id = up.user_id AND md.allowed = false), 0),
    COALESCE((SELECT count(*)::int FROM message_moderation_decisions mmd WHERE mmd.user_id = up.user_id), 0),
    v_total
  FROM user_profiles up
  WHERE p_search IS NULL OR up.display_name ILIKE '%' || p_search || '%'
  ORDER BY up.created_at DESC
  LIMIT p_limit OFFSET p_offset;
END;
$$;

-- Grant/revoke admin role (admin only)
CREATE OR REPLACE FUNCTION public.set_user_admin_role(p_user_id uuid, p_grant boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF p_user_id = auth.uid() AND NOT p_grant THEN
    RAISE EXCEPTION 'cannot_remove_own_admin';
  END IF;
  IF p_grant THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles WHERE user_id = p_user_id AND role = 'admin';
  END IF;
END;
$$;


-- =====================================================================
-- FILE: 20260518050600_ca69467a-fbee-47cc-9694-543f5c1d2a6a.sql
-- =====================================================================

REVOKE EXECUTE ON FUNCTION public.get_admin_dashboard_kpis() FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_daily_stats(int) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_message_block_stats(int) FROM anon;
REVOKE EXECUTE ON FUNCTION public.get_admin_user_stats(int, int, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.set_user_admin_role(uuid, boolean) FROM anon;


-- =====================================================================
-- FILE: 20260518051313_8ea68be9-98a5-4fe4-a728-7e3864fc21ad.sql
-- =====================================================================

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS banned_at timestamptz,
  ADD COLUMN IF NOT EXISTS banned_reason text,
  ADD COLUMN IF NOT EXISTS banned_by uuid;

CREATE OR REPLACE FUNCTION public.is_banned(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE user_id = _user_id AND banned_at IS NOT NULL
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_banned(uuid) FROM anon;

-- Block writes from banned users
DROP POLICY IF EXISTS "Authenticated users can create items" ON public.items;
CREATE POLICY "Authenticated users can create items" ON public.items
  FOR INSERT WITH CHECK (auth.uid() = user_id AND NOT public.is_banned(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can create claims" ON public.claims;
CREATE POLICY "Authenticated users can create claims" ON public.claims
  FOR INSERT WITH CHECK (auth.uid() = claimer_id AND NOT public.is_banned(auth.uid()));

DROP POLICY IF EXISTS "Claim participants can send messages" ON public.messages;
CREATE POLICY "Claim participants can send messages" ON public.messages
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id
    AND NOT public.is_banned(auth.uid())
    AND (
      auth.uid() IN (SELECT c.claimer_id FROM claims c WHERE c.id = messages.claim_id AND c.status = 'pending')
      OR auth.uid() IN (SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id WHERE c.id = messages.claim_id AND c.status = 'pending')
    )
  );

DROP POLICY IF EXISTS "Anyone authenticated can ask questions" ON public.item_questions;
CREATE POLICY "Anyone authenticated can ask questions" ON public.item_questions
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND auth.uid() = asker_id
    AND NOT public.is_banned(auth.uid())
  );

DROP POLICY IF EXISTS "Authenticated users can like" ON public.item_likes;
CREATE POLICY "Authenticated users can like" ON public.item_likes
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND NOT public.is_banned(auth.uid())
    AND auth.uid() <> (SELECT i.user_id FROM items i WHERE i.id = item_likes.item_id)
  );

-- Admin ban/unban RPC
CREATE OR REPLACE FUNCTION public.admin_set_user_ban(p_user_id uuid, p_ban boolean, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'cannot_ban_self';
  END IF;
  IF p_ban THEN
    UPDATE public.user_profiles
       SET banned_at = now(), banned_reason = p_reason, banned_by = auth.uid(), updated_at = now()
     WHERE user_id = p_user_id;
  ELSE
    UPDATE public.user_profiles
       SET banned_at = NULL, banned_reason = NULL, banned_by = NULL, updated_at = now()
     WHERE user_id = p_user_id;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_ban(uuid, boolean, text) FROM anon;

-- Update get_admin_user_stats to return is_banned
DROP FUNCTION IF EXISTS public.get_admin_user_stats(int, int, text);
CREATE OR REPLACE FUNCTION public.get_admin_user_stats(p_limit int DEFAULT 50, p_offset int DEFAULT 0, p_search text DEFAULT NULL)
RETURNS TABLE(
  user_id uuid,
  display_name text,
  avatar_url text,
  country text,
  points int,
  created_at timestamptz,
  is_admin boolean,
  is_banned boolean,
  banned_reason text,
  items_published int,
  claims_completed int,
  claims_failed int,
  items_blocked int,
  messages_blocked int,
  total_count int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT count(*)::int INTO v_total FROM user_profiles up
  WHERE p_search IS NULL OR up.display_name ILIKE '%' || p_search || '%';

  RETURN QUERY
  SELECT
    up.user_id,
    up.display_name,
    up.avatar_url,
    up.country,
    up.points,
    up.created_at,
    public.has_role(up.user_id, 'admin') AS is_admin,
    (up.banned_at IS NOT NULL) AS is_banned,
    up.banned_reason,
    COALESCE((SELECT count(*)::int FROM items i WHERE i.user_id = up.user_id), 0),
    COALESCE((SELECT count(*)::int FROM claims c WHERE c.claimer_id = up.user_id AND c.status = 'completed'), 0),
    COALESCE((SELECT count(*)::int FROM claims c WHERE c.claimer_id = up.user_id AND c.status = 'cancelled' AND c.cancellation_reason = 'claimer_giveup'), 0),
    COALESCE((SELECT count(*)::int FROM moderation_decisions md WHERE md.user_id = up.user_id AND md.allowed = false), 0),
    COALESCE((SELECT count(*)::int FROM message_moderation_decisions mmd WHERE mmd.user_id = up.user_id), 0),
    v_total
  FROM user_profiles up
  WHERE p_search IS NULL OR up.display_name ILIKE '%' || p_search || '%'
  ORDER BY up.created_at DESC
  LIMIT p_limit OFFSET p_offset;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_user_stats(int, int, text) FROM anon;


-- =====================================================================
-- FILE: 20260519220004_dc497646-8cb6-437f-baa0-aeaac08dea26.sql
-- =====================================================================
CREATE OR REPLACE FUNCTION public.send_pickup_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_owner uuid;
  v_title text;
  v_hours_left numeric;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT id, item_id, claimer_id, expires_at
    FROM claims
    WHERE status = 'pending'
      AND expires_at IS NOT NULL
      AND expires_at > now()
  LOOP
    SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = r.item_id;
    IF v_owner IS NULL THEN
      CONTINUE;
    END IF;

    v_hours_left := EXTRACT(EPOCH FROM (r.expires_at - now())) / 3600.0;

    -- Reminder 1: ~24h after request (≈48h remaining out of 72h). Send when 36-60h remaining.
    IF v_hours_left <= 60 AND v_hours_left > 36 THEN
      IF NOT EXISTS (
        SELECT 1 FROM notifications
        WHERE user_id = v_owner AND claim_id = r.id AND type = 'pickup_reminder_day1'
      ) THEN
        INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
        VALUES (
          v_owner,
          'pickup_reminder_day1',
          'È passato 1 giorno dalla richiesta di ritiro per "' || v_title || '". Ti restano 2 giorni per rispondere.',
          '/item/' || r.item_id,
          r.item_id,
          r.id,
          r.claimer_id
        );
        v_count := v_count + 1;
      END IF;
    END IF;

    -- Reminder 2: ~48h after request (≈24h remaining). Send when 12-36h remaining.
    IF v_hours_left <= 36 AND v_hours_left > 12 THEN
      IF NOT EXISTS (
        SELECT 1 FROM notifications
        WHERE user_id = v_owner AND claim_id = r.id AND type = 'pickup_reminder_day2'
      ) THEN
        INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
        VALUES (
          v_owner,
          'pickup_reminder_day2',
          'Manca solo 1 giorno prima che il ritiro per "' || v_title || '" scada e fallisca. Rispondi ora!',
          '/item/' || r.item_id,
          r.item_id,
          r.id,
          r.claimer_id
        );
        v_count := v_count + 1;
      END IF;
    END IF;
  END LOOP;
  RETURN v_count;
END;
$$;

-- Schedule reminders every 15 minutes
DO $$
BEGIN
  PERFORM cron.unschedule('send-pickup-reminders');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

SELECT cron.schedule(
  'send-pickup-reminders',
  '*/15 * * * *',
  $$ SELECT public.send_pickup_reminders(); $$
);

-- =====================================================================
-- FILE: 20260524205408_0b170ce5-c151-4e60-9a9c-3371a6c02a50.sql
-- =====================================================================
create or replace function public.get_user_leaderboard_rank(
  p_user_id uuid,
  p_country text default null
) returns integer
language sql
stable
security definer
set search_path = public
as $$
  with me as (
    select points, created_at, country
    from user_profiles
    where user_id = p_user_id
      and banned_at is null
      and points > 0
  )
  select case
    when (select points from me) is null then null
    else 1 + (
      select count(*)::int
      from user_profiles up, me
      where up.banned_at is null
        and up.points > 0
        and (p_country is null or p_country = 'all' or up.country = p_country)
        and (
          up.points > me.points
          or (up.points = me.points and up.created_at < me.created_at)
        )
    )
  end;
$$;

-- =====================================================================
-- FILE: 20260525142608_ffa55de8-1096-4df4-8f4e-aa67892978e3.sql
-- =====================================================================

create table public.urban_areas (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  country text not null,
  lat double precision,
  lng double precision,
  is_autonomous boolean not null default true,
  parent_id uuid references public.urban_areas(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index urban_areas_name_country_idx on public.urban_areas(lower(name), lower(country));

create table public.urban_area_aliases (
  id uuid primary key default gen_random_uuid(),
  alias text not null,
  country text not null,
  urban_area_id uuid not null references public.urban_areas(id) on delete cascade,
  created_at timestamptz not null default now()
);
create unique index urban_area_aliases_unique on public.urban_area_aliases(lower(alias), lower(country));

alter table public.user_profiles
  add column urban_area_id uuid references public.urban_areas(id) on delete set null;
create index user_profiles_urban_area_idx on public.user_profiles(urban_area_id);

create table public.point_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  counterpart_id uuid,
  claim_id uuid,
  kind text not null,
  points integer not null,
  month_key text not null,
  suspicious boolean not null default false,
  created_at timestamptz not null default now()
);
create index point_events_user_month_idx on public.point_events(user_id, month_key);
create index point_events_pair_idx on public.point_events(user_id, counterpart_id, created_at desc);

create table public.monthly_winners (
  id uuid primary key default gen_random_uuid(),
  month_key text not null,
  urban_area_id uuid not null references public.urban_areas(id) on delete cascade,
  rank integer not null,
  user_id uuid not null,
  points integer not null,
  tokens_awarded integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index monthly_winners_unique on public.monthly_winners(month_key, urban_area_id, rank);

alter table public.urban_areas enable row level security;
alter table public.urban_area_aliases enable row level security;
alter table public.point_events enable row level security;
alter table public.monthly_winners enable row level security;

create policy "Anyone can view urban areas" on public.urban_areas for select using (true);
create policy "Anyone can view aliases" on public.urban_area_aliases for select using (true);
create policy "Anyone can view point events" on public.point_events for select using (true);
create policy "Anyone can view monthly winners" on public.monthly_winners for select using (true);

create trigger urban_areas_set_updated_at
  before update on public.urban_areas
  for each row execute function public.update_updated_at_column();

insert into public.urban_areas (name, country, lat, lng, is_autonomous) values
  ('Milano Urban Area','Italy',45.4642,9.1900,true),
  ('Roma Urban Area','Italy',41.9028,12.4964,true),
  ('Napoli Urban Area','Italy',40.8518,14.2681,true),
  ('Torino Urban Area','Italy',45.0703,7.6869,true),
  ('Palermo Urban Area','Italy',38.1157,13.3615,true),
  ('Genova Urban Area','Italy',44.4056,8.9463,true),
  ('Bologna Urban Area','Italy',44.4949,11.3426,true),
  ('Firenze Urban Area','Italy',43.7696,11.2558,true),
  ('Bari Urban Area','Italy',41.1171,16.8719,true),
  ('Catania Urban Area','Italy',37.5079,15.0830,true),
  ('Venezia Urban Area','Italy',45.4408,12.3155,true),
  ('Verona Urban Area','Italy',45.4384,10.9916,true),
  ('Padova Urban Area','Italy',45.4064,11.8768,true),
  ('Trieste Urban Area','Italy',45.6495,13.7768,true),
  ('Ravenna Urban Area','Italy',44.4184,12.2035,true),
  ('Viterbo Urban Area','Italy',42.4175,12.1067,true),
  ('Perugia Urban Area','Italy',43.1107,12.3908,true),
  ('Ancona Urban Area','Italy',43.6158,13.5189,true),
  ('Cagliari Urban Area','Italy',39.2238,9.1217,true),
  ('Brescia Urban Area','Italy',45.5416,10.2118,true);

insert into public.urban_area_aliases (alias, country, urban_area_id)
select c.alias, 'Italy', ua.id
from (values
  ('milano','Milano Urban Area'),('roma','Roma Urban Area'),('napoli','Napoli Urban Area'),
  ('torino','Torino Urban Area'),('palermo','Palermo Urban Area'),('genova','Genova Urban Area'),
  ('bologna','Bologna Urban Area'),('firenze','Firenze Urban Area'),('bari','Bari Urban Area'),
  ('catania','Catania Urban Area'),('venezia','Venezia Urban Area'),('verona','Verona Urban Area'),
  ('padova','Padova Urban Area'),('trieste','Trieste Urban Area'),('ravenna','Ravenna Urban Area'),
  ('viterbo','Viterbo Urban Area'),('perugia','Perugia Urban Area'),('ancona','Ancona Urban Area'),
  ('cagliari','Cagliari Urban Area'),('brescia','Brescia Urban Area')
) c(alias, ua_name)
join public.urban_areas ua on ua.name = c.ua_name and ua.country = 'Italy';

create or replace function public.resolve_urban_area(
  p_city text,
  p_country text default 'Italy',
  p_lat double precision default null,
  p_lng double precision default null
) returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  v_id uuid;
  v_country text := coalesce(p_country, 'Italy');
begin
  if p_city is not null and length(trim(p_city)) > 0 then
    select urban_area_id into v_id
    from urban_area_aliases
    where lower(alias) = lower(trim(p_city))
      and lower(country) = lower(v_country)
    limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  if p_lat is not null and p_lng is not null then
    select id into v_id
    from urban_areas
    where is_autonomous = true
      and lat is not null and lng is not null
      and 6371 * acos(
            least(1.0, greatest(-1.0,
              cos(radians(p_lat)) * cos(radians(lat)) *
              cos(radians(lng) - radians(p_lng)) +
              sin(radians(p_lat)) * sin(radians(lat))
            ))
          ) <= 40
    order by 6371 * acos(
            least(1.0, greatest(-1.0,
              cos(radians(p_lat)) * cos(radians(lat)) *
              cos(radians(lng) - radians(p_lng)) +
              sin(radians(p_lat)) * sin(radians(lat))
            ))
          ) asc
    limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  return null;
end;
$$;

create or replace function public.award_points(
  p_user_id uuid,
  p_kind text,
  p_points integer,
  p_claim_id uuid default null,
  p_counterpart_id uuid default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_recent_pair int;
  v_today_count int;
  v_month text := to_char(now(), 'YYYY-MM');
begin
  if p_user_id is null or p_points = 0 then return; end if;

  if p_points > 0 then
    if p_counterpart_id is not null then
      select count(*) into v_recent_pair
      from point_events
      where user_id = p_user_id
        and counterpart_id = p_counterpart_id
        and points > 0
        and created_at > now() - interval '7 days';
      if v_recent_pair > 0 then return; end if;
    end if;

    select count(*) into v_today_count
    from point_events
    where user_id = p_user_id
      and points > 0
      and created_at::date = current_date;
    if v_today_count >= 3 then return; end if;
  end if;

  insert into point_events (user_id, counterpart_id, claim_id, kind, points, month_key)
  values (p_user_id, p_counterpart_id, p_claim_id, p_kind, p_points, v_month);

  insert into user_profiles (user_id, points)
  values (p_user_id, greatest(0, p_points))
  on conflict (user_id) do update
    set points = greatest(0, user_profiles.points + p_points),
        updated_at = now();
end;
$$;

drop trigger if exists award_points_on_item_publish_trigger on public.items;
drop trigger if exists trg_award_points_on_item_publish on public.items;
drop function if exists public.award_points_on_item_publish() cascade;

create or replace function public.handle_claim_points()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_owner uuid;
  v_first_exchange boolean;
begin
  if (TG_OP = 'UPDATE') and OLD.status is distinct from NEW.status then
    select user_id into v_owner from items where id = NEW.item_id;

    if NEW.status = 'completed' then
      select not exists (
        select 1 from point_events
        where ((user_id = v_owner and counterpart_id = NEW.claimer_id)
            or (user_id = NEW.claimer_id and counterpart_id = v_owner))
          and points > 0
      ) into v_first_exchange;

      perform public.award_points(v_owner, 'pickup_completed', 10, NEW.id, NEW.claimer_id);
      perform public.award_points(NEW.claimer_id, 'claim_completed', 15, NEW.id, v_owner);

      if v_first_exchange then
        perform public.award_points(v_owner, 'first_exchange_bonus', 10, NEW.id, NEW.claimer_id);
        perform public.award_points(NEW.claimer_id, 'first_exchange_bonus', 10, NEW.id, v_owner);
      end if;

    elsif NEW.status = 'cancelled' and NEW.cancellation_reason = 'owner_no_response' then
      perform public.award_points(v_owner, 'penalty_no_response', -10, NEW.id, NEW.claimer_id);
    end if;
  end if;
  return NEW;
end;
$$;

drop trigger if exists trg_claim_points on public.claims;
create trigger trg_claim_points
  after update on public.claims
  for each row execute function public.handle_claim_points();

create or replace function public.get_monthly_leaderboard(
  p_urban_area_id uuid default null,
  p_month_key text default null,
  p_limit int default 50
) returns table(user_id uuid, display_name text, country text, urban_area_id uuid, points integer)
language sql stable security definer set search_path = public
as $$
  with month as (select coalesce(p_month_key, to_char(now(),'YYYY-MM')) as m)
  select
    up.user_id,
    up.display_name,
    up.country,
    up.urban_area_id,
    coalesce(sum(pe.points)::int, 0) as points
  from user_profiles up
  left join point_events pe
    on pe.user_id = up.user_id
   and pe.month_key = (select m from month)
   and pe.suspicious = false
  where up.banned_at is null
    and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
  group by up.user_id, up.display_name, up.country, up.urban_area_id, up.created_at
  having coalesce(sum(pe.points)::int, 0) > 0
  order by points desc, up.created_at asc
  limit greatest(1, least(p_limit, 200));
$$;

create or replace function public.get_user_monthly_rank(
  p_user_id uuid,
  p_urban_area_id uuid default null,
  p_month_key text default null
) returns integer
language plpgsql stable security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now(),'YYYY-MM'));
  v_my int;
  v_better int;
begin
  select coalesce(sum(points)::int, 0) into v_my
  from point_events
  where user_id = p_user_id and month_key = v_month and suspicious = false;
  if v_my <= 0 then return null; end if;

  with totals as (
    select up.user_id, up.created_at,
           coalesce(sum(pe.points)::int, 0) as pts
    from user_profiles up
    left join point_events pe
      on pe.user_id = up.user_id
     and pe.month_key = v_month
     and pe.suspicious = false
    where up.banned_at is null
      and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
    group by up.user_id, up.created_at
  )
  select count(*)::int into v_better
  from totals t, (select created_at from user_profiles where user_id = p_user_id) me
  where t.pts > v_my
     or (t.pts = v_my and t.created_at < me.created_at and t.user_id <> p_user_id);

  return v_better + 1;
end;
$$;

create or replace function public.finalize_monthly_winners(p_month_key text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now() - interval '1 day','YYYY-MM'));
  v_count int := 0;
  r record;
  v_tokens int;
begin
  if exists (select 1 from monthly_winners where month_key = v_month) then
    return 0;
  end if;

  for r in
    select ua.id as urban_area_id, lb.user_id, lb.points,
           row_number() over (partition by ua.id order by lb.points desc) as rnk
    from urban_areas ua
    join lateral (
      select * from public.get_monthly_leaderboard(ua.id, v_month, 3)
    ) lb on true
  loop
    if r.rnk > 3 then continue; end if;
    v_tokens := case r.rnk when 1 then 20 when 2 then 10 when 3 then 5 else 0 end;

    insert into monthly_winners (month_key, urban_area_id, rank, user_id, points, tokens_awarded)
    values (v_month, r.urban_area_id, r.rnk, r.user_id, r.points, v_tokens);

    insert into user_tokens (user_id, balance)
    values (r.user_id, v_tokens)
    on conflict (user_id) do update
      set balance = user_tokens.balance + v_tokens, updated_at = now();

    insert into notifications (user_id, type, content, link)
    values (r.user_id, 'monthly_winner',
      'Congratulazioni! Hai vinto la classifica mensile (' || r.rnk || '° posto) e ricevi ' || v_tokens || ' token.',
      '/leaderboard');

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

create or replace function public.recompute_urban_area_autonomy()
returns void
language plpgsql security definer set search_path = public
as $$
begin
  update urban_areas ua
  set is_autonomous = sub.active_users >= 50
  from (
    select urban_area_id, count(distinct user_id) as active_users
    from point_events
    where created_at > now() - interval '30 days'
      and points > 0
    group by urban_area_id
  ) sub
  where sub.urban_area_id = ua.id
    and ua.parent_id is not null;
end;
$$;

update public.user_profiles set points = 0, updated_at = now() where points <> 0;


-- =====================================================================
-- FILE: 20260525142628_e678e1f2-1a6d-4cb2-a37f-3bc80b344758.sql
-- =====================================================================

revoke execute on function public.award_points(uuid, text, integer, uuid, uuid) from public, anon, authenticated;
revoke execute on function public.finalize_monthly_winners(text) from public, anon, authenticated;
revoke execute on function public.recompute_urban_area_autonomy() from public, anon, authenticated;


-- =====================================================================
-- FILE: 20260525143256_9809545c-2af9-4076-8102-bdc23ecf00a9.sql
-- =====================================================================

insert into public.urban_areas (name, country, lat, lng, is_autonomous) values
  ('Paris Urban Area','France',48.8566,2.3522,true),
  ('Berlin Urban Area','Germany',52.5200,13.4050,true),
  ('Madrid Urban Area','Spain',40.4168,-3.7038,true),
  ('Barcelona Urban Area','Spain',41.3851,2.1734,true),
  ('Amsterdam Urban Area','Netherlands',52.3676,4.9041,true),
  ('Vienna Urban Area','Austria',48.2082,16.3738,true),
  ('Brussels Urban Area','Belgium',50.8503,4.3517,true),
  ('Lisbon Urban Area','Portugal',38.7223,-9.1393,true),
  ('Prague Urban Area','Czech Republic',50.0755,14.4378,true),
  ('Athens Urban Area','Greece',37.9838,23.7275,true),
  ('Warsaw Urban Area','Poland',52.2297,21.0122,true),
  ('Stockholm Urban Area','Sweden',59.3293,18.0686,true),
  ('Copenhagen Urban Area','Denmark',55.6761,12.5683,true),
  ('Dublin Urban Area','Ireland',53.3498,-6.2603,true),
  ('London Urban Area','United Kingdom',51.5074,-0.1278,true),
  ('Manchester Urban Area','United Kingdom',53.4808,-2.2426,true),
  ('New York Urban Area','United States',40.7128,-74.0060,true),
  ('Los Angeles Urban Area','United States',34.0522,-118.2437,true),
  ('Chicago Urban Area','United States',41.8781,-87.6298,true),
  ('San Francisco Urban Area','United States',37.7749,-122.4194,true),
  ('Miami Urban Area','United States',25.7617,-80.1918,true),
  ('Boston Urban Area','United States',42.3601,-71.0589,true),
  ('Seattle Urban Area','United States',47.6062,-122.3321,true),
  ('Mexico City Urban Area','Mexico',19.4326,-99.1332,true),
  ('São Paulo Urban Area','Brazil',-23.5505,-46.6333,true),
  ('Rio de Janeiro Urban Area','Brazil',-22.9068,-43.1729,true),
  ('Buenos Aires Urban Area','Argentina',-34.6037,-58.3816,true),
  ('Bogotá Urban Area','Colombia',4.7110,-74.0721,true),
  ('Lima Urban Area','Peru',-12.0464,-77.0428,true),
  ('Santiago Urban Area','Chile',-33.4489,-70.6693,true);

insert into public.urban_area_aliases (alias, country, urban_area_id)
select a.alias, ua.country, ua.id
from (values
  ('paris','Paris Urban Area'), ('parigi','Paris Urban Area'),
  ('berlin','Berlin Urban Area'), ('berlino','Berlin Urban Area'),
  ('madrid','Madrid Urban Area'),
  ('barcelona','Barcelona Urban Area'), ('barcellona','Barcelona Urban Area'),
  ('amsterdam','Amsterdam Urban Area'),
  ('vienna','Vienna Urban Area'), ('wien','Vienna Urban Area'),
  ('brussels','Brussels Urban Area'), ('bruxelles','Brussels Urban Area'),
  ('lisbon','Lisbon Urban Area'), ('lisboa','Lisbon Urban Area'), ('lisbona','Lisbon Urban Area'),
  ('prague','Prague Urban Area'), ('praha','Prague Urban Area'), ('praga','Prague Urban Area'),
  ('athens','Athens Urban Area'), ('atene','Athens Urban Area'),
  ('warsaw','Warsaw Urban Area'), ('warszawa','Warsaw Urban Area'), ('varsavia','Warsaw Urban Area'),
  ('stockholm','Stockholm Urban Area'), ('stoccolma','Stockholm Urban Area'),
  ('copenhagen','Copenhagen Urban Area'), ('københavn','Copenhagen Urban Area'), ('copenaghen','Copenhagen Urban Area'),
  ('dublin','Dublin Urban Area'), ('dublino','Dublin Urban Area'),
  ('london','London Urban Area'), ('londra','London Urban Area'),
  ('manchester','Manchester Urban Area'),
  ('new york','New York Urban Area'), ('nyc','New York Urban Area'),
  ('los angeles','Los Angeles Urban Area'), ('la','Los Angeles Urban Area'),
  ('chicago','Chicago Urban Area'),
  ('san francisco','San Francisco Urban Area'), ('sf','San Francisco Urban Area'),
  ('miami','Miami Urban Area'),
  ('boston','Boston Urban Area'),
  ('seattle','Seattle Urban Area'),
  ('mexico city','Mexico City Urban Area'), ('ciudad de méxico','Mexico City Urban Area'), ('città del messico','Mexico City Urban Area'),
  ('são paulo','São Paulo Urban Area'), ('sao paulo','São Paulo Urban Area'), ('san paolo','São Paulo Urban Area'),
  ('rio de janeiro','Rio de Janeiro Urban Area'), ('rio','Rio de Janeiro Urban Area'),
  ('buenos aires','Buenos Aires Urban Area'),
  ('bogota','Bogotá Urban Area'), ('bogotá','Bogotá Urban Area'),
  ('lima','Lima Urban Area'),
  ('santiago','Santiago Urban Area')
) a(alias, ua_name)
join public.urban_areas ua on ua.name = a.ua_name;

-- Match aliases ignoring country, so the user's free-text country field
-- doesn't need to be consistent with the seed data.
create or replace function public.resolve_urban_area(
  p_city text,
  p_country text default null,
  p_lat double precision default null,
  p_lng double precision default null
) returns uuid
language plpgsql stable security definer set search_path = public
as $$
declare
  v_id uuid;
begin
  if p_city is not null and length(trim(p_city)) > 0 then
    select urban_area_id into v_id
    from urban_area_aliases
    where lower(alias) = lower(trim(p_city))
    limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  if p_lat is not null and p_lng is not null then
    select id into v_id
    from urban_areas
    where is_autonomous = true
      and lat is not null and lng is not null
      and 6371 * acos(
            least(1.0, greatest(-1.0,
              cos(radians(p_lat)) * cos(radians(lat)) *
              cos(radians(lng) - radians(p_lng)) +
              sin(radians(p_lat)) * sin(radians(lat))
            ))
          ) <= 40
    order by 6371 * acos(
            least(1.0, greatest(-1.0,
              cos(radians(p_lat)) * cos(radians(lat)) *
              cos(radians(lng) - radians(p_lng)) +
              sin(radians(p_lat)) * sin(radians(lat))
            ))
          ) asc
    limit 1;
    if v_id is not null then return v_id; end if;
  end if;

  return null;
end;
$$;


-- =====================================================================
-- FILE: 20260528182042_4749790a-ec72-4626-8aa7-15ed7f492668.sql
-- =====================================================================

ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS premium_last_unlock_at timestamptz;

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

  -- Premium daily-unlock enforcement: 1 unlock per calendar day (Europe/Rome)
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


-- =====================================================================
-- FILE: 20260531192753_3805455d-d096-4f78-b5a3-60eb80dc5561.sql
-- =====================================================================

-- 1) RPC: add_user_tokens
CREATE OR REPLACE FUNCTION public.add_user_tokens(p_user_id uuid, p_amount integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 THEN
    RETURN;
  END IF;
  INSERT INTO public.user_tokens (user_id, balance)
  VALUES (p_user_id, p_amount)
  ON CONFLICT (user_id)
  DO UPDATE SET balance = public.user_tokens.balance + EXCLUDED.balance,
                updated_at = now();
END;
$$;

-- 2) Table: item_watchers
CREATE TABLE public.item_watchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL,
  user_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (item_id, user_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.item_watchers TO authenticated;
GRANT ALL ON public.item_watchers TO service_role;

ALTER TABLE public.item_watchers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own watch"
ON public.item_watchers
FOR ALL
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Item owners can view watchers of their items"
ON public.item_watchers
FOR SELECT
TO authenticated
USING (
  auth.uid() IN (
    SELECT i.user_id FROM public.items i WHERE i.id = item_watchers.item_id
  )
);

CREATE INDEX idx_item_watchers_item ON public.item_watchers(item_id);
CREATE INDEX idx_item_watchers_user ON public.item_watchers(user_id);


-- =====================================================================
-- FILE: 20260531200000_add_user_tokens_rpc.sql
-- =====================================================================
-- Atomic token addition: avoids race conditions from read-then-update patterns.
CREATE OR REPLACE FUNCTION public.add_user_tokens(p_user_id uuid, p_amount int)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  INSERT INTO public.user_tokens (user_id, balance)
  VALUES (p_user_id, p_amount)
  ON CONFLICT (user_id)
  DO UPDATE SET balance = user_tokens.balance + EXCLUDED.balance;
END;
$$;


-- =====================================================================
-- FILE: 20260531200100_create_item_watchers.sql
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.item_watchers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES public.items(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (item_id, user_id)
);

ALTER TABLE public.item_watchers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own watches"
  ON public.item_watchers
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);


-- =====================================================================
-- FILE: 20260601090000_a_geo_clustering_schema.sql
-- =====================================================================
-- =====================================================================
-- ReToken redesign — BLOCCO 2 (Urban Clustering) : schema + helper geo
-- =====================================================================
-- Introduce uno strato di "zone" (celle di griglia geografica) come atomo
-- indivisibile. Le urban_areas diventano cluster emergenti di celle contigue,
-- derivati da un job periodico (vedi migration _b_). Niente estensioni esotiche
-- (no PostGIS/H3): griglia lat/lng a 0.1° (~11 km) + distanza haversine.
-- Vincolo di progetto: "semplice ma emergente", scalabile globalmente.

-- ---------------------------------------------------------------------
-- 1. Estensione tabella urban_areas (cluster dinamici)
-- ---------------------------------------------------------------------
alter table public.urban_areas
  add column if not exists status text not null default 'autonomous',  -- nascent | autonomous | dormant
  add column if not exists seed_cell text,                             -- cella-centro del cluster (identita stabile)
  add column if not exists activity_score numeric not null default 0,
  add column if not exists active_users integer not null default 0,
  add column if not exists last_clustered_at timestamptz;

-- Le 20 aree seed preesistenti restano ancore "named": status coerente con is_autonomous.
update public.urban_areas
  set status = case when is_autonomous then 'autonomous' else 'nascent' end
  where status is null;

create index if not exists urban_areas_seed_cell_idx on public.urban_areas(seed_cell);
create index if not exists urban_areas_status_idx on public.urban_areas(status);

-- ---------------------------------------------------------------------
-- 2. Tabella zones : celle di griglia con attivita aggregata (rolling 30g)
-- ---------------------------------------------------------------------
create table if not exists public.zones (
  cell text primary key,                 -- chiave griglia "latIdx:lngIdx"
  centroid_lat double precision not null,
  centroid_lng double precision not null,
  urban_area_id uuid references public.urban_areas(id) on delete set null,
  active_users integer not null default 0,
  completed_exchanges integer not null default 0,
  distinct_pairs integer not null default 0,
  activity_score numeric not null default 0,
  updated_at timestamptz not null default now()
);
create index if not exists zones_urban_area_idx on public.zones(urban_area_id);

alter table public.zones enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='zones' and policyname='Anyone can view zones') then
    create policy "Anyone can view zones" on public.zones for select using (true);
  end if;
end $$;

-- ---------------------------------------------------------------------
-- 3. Ledger dei token bruciati (sink reale) : base del reward deflazionario
-- ---------------------------------------------------------------------
-- Una riga = 1 token realmente consumato (pickup completato da claimer non-premium).
-- attribuito all'area dove e' avvenuto lo scambio. Fonte di verita per il pool premi.
create table if not exists public.token_burns (
  id uuid primary key default gen_random_uuid(),
  month_key text not null,
  urban_area_id uuid references public.urban_areas(id) on delete set null,
  user_id uuid not null,
  claim_id uuid,
  amount integer not null default 1,
  created_at timestamptz not null default now()
);
create index if not exists token_burns_month_area_idx on public.token_burns(month_key, urban_area_id);

alter table public.token_burns enable row level security;
-- nessuna policy di select pubblica: dato economico interno (accessibile solo via SECURITY DEFINER)

-- ---------------------------------------------------------------------
-- 4. Helper geografici (griglia + distanza)
-- ---------------------------------------------------------------------
-- Dimensione cella: 0.1 grado (~11 km in latitudine). Tunable in un solo punto.
create or replace function public.geo_cell(p_lat double precision, p_lng double precision)
returns text
language sql immutable
as $$
  select case
    when p_lat is null or p_lng is null then null
    else floor(p_lat * 10)::int::text || ':' || floor(p_lng * 10)::int::text
  end;
$$;

create or replace function public.geo_cell_lat(p_cell text)
returns double precision
language sql immutable
as $$
  select (split_part(p_cell, ':', 1))::numeric / 10.0 + 0.05;
$$;

create or replace function public.geo_cell_lng(p_cell text)
returns double precision
language sql immutable
as $$
  select (split_part(p_cell, ':', 2))::numeric / 10.0 + 0.05;
$$;

-- Distanza haversine in km (stessa formula gia usata in resolve_urban_area).
create or replace function public.km_distance(
  p_lat1 double precision, p_lng1 double precision,
  p_lat2 double precision, p_lng2 double precision
) returns double precision
language sql immutable
as $$
  select 6371 * acos(
    least(1.0, greatest(-1.0,
      cos(radians(p_lat1)) * cos(radians(p_lat2)) *
      cos(radians(p_lng2) - radians(p_lng1)) +
      sin(radians(p_lat1)) * sin(radians(p_lat2))
    ))
  );
$$;


-- =====================================================================
-- FILE: 20260601090100_b_clustering_engine.sql
-- =====================================================================
-- =====================================================================
-- ReToken redesign — BLOCCO 2 : motore di clustering emergente
-- =====================================================================
-- recompute_clusters() ricostruisce le Urban Area dall'attivita reale (30g):
--   1. attivita per cella (utenti distinti, scambi completati, coppie distinte)
--   2. "centri" = massimi locali entro R_JOIN (mean-shift / canopy clustering)
--   3. ogni cella attiva -> centro piu vicino entro R_JOIN
--   4. aggregazione per cluster -> status nascent/autonomous per soglia
--   5. identita stabile: match per seed_cell, poi per prossimita ad area esistente
--   6. assegnazione urban_area_id a zone e utenti (da attivita verificata)
-- Espansione/split/merge emergono naturalmente dai massimi locali sulla griglia.

create or replace function public.recompute_clusters()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  -- ---- parametri (tunable in un solo punto) ----
  c_window      interval := interval '30 days';
  c_r_join_km   double precision := 30;   -- raggio aggregazione cella->centro
  c_match_km    double precision := 30;   -- riuso di un'area esistente per prossimita
  c_t_seed      numeric := 3;             -- attivita minima per essere un centro candidato
  c_t_auto      integer := 20;            -- utenti distinti per cluster -> autonomous
  -- ----------------------------------------------
  r record;
  v_area uuid;
  v_count integer := 0;
  v_status text;
begin
  -- 0) pulizia tabelle temporanee
  drop table if exists tmp_recent, tmp_cellact, tmp_centers, tmp_assign, tmp_cluster, tmp_userarea;

  -- 1) scambi completati recenti, con cella dell'oggetto
  create temp table tmp_recent on commit drop as
    select c.id as claim_id, c.claimer_id, i.user_id as owner_id,
           public.geo_cell(i.latitude, i.longitude) as cell
    from claims c
    join items i on i.id = c.item_id
    where c.status = 'completed'
      and c.updated_at > now() - c_window
      and i.latitude is not null and i.longitude is not null;

  -- 2) attivita per cella
  create temp table tmp_cellact on commit drop as
    with participants as (
      select cell, owner_id as uid from tmp_recent where cell is not null
      union all
      select cell, claimer_id from tmp_recent where cell is not null
    ),
    users as (
      select cell, count(distinct uid) as n_users from participants group by cell
    ),
    completed as (
      select cell, count(*) as n_completed from tmp_recent where cell is not null group by cell
    ),
    pairs as (
      select cell, count(*) as n_pairs from (
        select distinct cell, least(owner_id, claimer_id) a, greatest(owner_id, claimer_id) b
        from tmp_recent where cell is not null
      ) p group by cell
    )
    select u.cell,
           public.geo_cell_lat(u.cell) as lat,
           public.geo_cell_lng(u.cell) as lng,
           u.n_users,
           coalesce(cp.n_completed, 0) as n_completed,
           coalesce(pr.n_pairs, 0) as n_pairs,
           -- pesi: w_u=1, w_x=2, w_e=3 (interazione tra persone diverse > volume grezzo)
           (u.n_users + 2 * coalesce(cp.n_completed,0) + 3 * coalesce(pr.n_pairs,0))::numeric as activity
    from users u
    left join completed cp on cp.cell = u.cell
    left join pairs pr on pr.cell = u.cell;

  -- 3) centri = massimi locali entro R_JOIN (nessun'altra cella piu attiva nel raggio)
  create temp table tmp_centers on commit drop as
    select c1.cell, c1.lat, c1.lng, c1.activity
    from tmp_cellact c1
    where c1.activity >= c_t_seed
      and not exists (
        select 1 from tmp_cellact c2
        where c2.cell <> c1.cell
          and (c2.activity > c1.activity
               or (c2.activity = c1.activity and c2.cell < c1.cell))
          and public.km_distance(c1.lat, c1.lng, c2.lat, c2.lng) <= c_r_join_km
      );

  -- 4) ogni cella attiva -> centro piu vicino entro R_JOIN
  create temp table tmp_assign on commit drop as
    select ca.cell, ca.lat, ca.lng, ca.activity,
      (select ce.cell from tmp_centers ce
        where public.km_distance(ca.lat, ca.lng, ce.lat, ce.lng) <= c_r_join_km
        order by public.km_distance(ca.lat, ca.lng, ce.lat, ce.lng) asc, ce.cell asc
        limit 1) as center_cell
    from tmp_cellact ca;

  -- 5) aggregazione per cluster (centro) : utenti distinti dell'intero cluster
  create temp table tmp_cluster on commit drop as
    with members as (
      select a.cell, a.center_cell from tmp_assign a where a.center_cell is not null
    ),
    cluster_participants as (
      select m.center_cell, p.uid
      from members m
      join (
        select cell, owner_id as uid from tmp_recent where cell is not null
        union all
        select cell, claimer_id from tmp_recent where cell is not null
      ) p on p.cell = m.cell
    ),
    cluster_users as (
      select center_cell, count(distinct uid) as n_users
      from cluster_participants group by center_cell
    ),
    cluster_act as (
      select center_cell, sum(activity) as activity
      from tmp_assign where center_cell is not null group by center_cell
    )
    select ce.cell as center_cell, ce.lat, ce.lng,
           coalesce(cu.n_users, 0) as n_users,
           coalesce(cak.activity, 0) as activity
    from tmp_centers ce
    left join cluster_users cu on cu.center_cell = ce.cell
    left join cluster_act cak on cak.center_cell = ce.cell;

  -- 6) materializza urban_areas per ogni cluster (identita stabile)
  for r in select * from tmp_cluster loop
    v_status := case when r.n_users >= c_t_auto then 'autonomous' else 'nascent' end;

    -- 6a) match per seed_cell (cluster gia esistente)
    select id into v_area from urban_areas where seed_cell = r.center_cell limit 1;

    -- 6b) altrimenti riusa un'area esistente vicina (preserva nomi e storico vincitori)
    if v_area is null then
      select id into v_area from urban_areas
      where lat is not null and lng is not null
        and public.km_distance(lat, lng, r.lat, r.lng) <= c_match_km
      order by public.km_distance(lat, lng, r.lat, r.lng) asc
      limit 1;
    end if;

    -- 6c) altrimenti crea una nuova area emergente
    if v_area is null then
      insert into urban_areas (name, country, lat, lng, is_autonomous, status, seed_cell)
      values ('Urban Area ' || round(r.lat::numeric, 2) || ', ' || round(r.lng::numeric, 2),
              'Unknown', r.lat, r.lng, v_status = 'autonomous', v_status, r.center_cell)
      returning id into v_area;
    end if;

    update urban_areas
      set seed_cell = r.center_cell,
          lat = r.lat, lng = r.lng,
          status = v_status,
          is_autonomous = (v_status = 'autonomous'),
          activity_score = r.activity,
          active_users = r.n_users,
          last_clustered_at = now(),
          updated_at = now()
      where id = v_area;

    -- 6d) collega le celle del cluster a questa area (upsert zones)
    insert into zones (cell, centroid_lat, centroid_lng, urban_area_id, activity_score, updated_at)
    select a.cell, a.lat, a.lng, v_area, a.activity, now()
    from tmp_assign a
    where a.center_cell = r.center_cell
    on conflict (cell) do update
      set urban_area_id = excluded.urban_area_id,
          centroid_lat = excluded.centroid_lat,
          centroid_lng = excluded.centroid_lng,
          activity_score = excluded.activity_score,
          updated_at = now();

    v_count := v_count + 1;
  end loop;

  -- 7) isteresi/merge : aree senza cluster attivo questo ciclo -> dormant
  update urban_areas
    set status = 'dormant', is_autonomous = false, updated_at = now()
  where seed_cell is not null
    and (last_clustered_at is null or last_clustered_at < now() - interval '1 hour');

  -- 8) celle orfane (nessun centro nel raggio) -> staccate da ogni area
  update zones z set urban_area_id = null, updated_at = now()
  where z.cell in (select cell from tmp_assign where center_cell is null);

  -- 9) assegnazione area all'utente : cluster dove ha PIU scambi completati (attivita verificata)
  create temp table tmp_userarea on commit drop as
    with uc as (
      select p.uid, z.urban_area_id, count(*) as n
      from (
        select cell, owner_id as uid from tmp_recent where cell is not null
        union all
        select cell, claimer_id from tmp_recent where cell is not null
      ) p
      join zones z on z.cell = p.cell
      where z.urban_area_id is not null
      group by p.uid, z.urban_area_id
    ),
    ranked as (
      select uid, urban_area_id,
             row_number() over (partition by uid order by n desc, urban_area_id) as rn
      from uc
    )
    select uid, urban_area_id from ranked where rn = 1;

  update user_profiles up
    set urban_area_id = ua.urban_area_id, updated_at = now()
  from tmp_userarea ua
  where ua.uid = up.user_id
    and up.urban_area_id is distinct from ua.urban_area_id;

  return v_count;
end;
$$;

revoke execute on function public.recompute_clusters() from public, anon, authenticated;

-- Backward-compat: la vecchia funzione (no-op) ora delega al nuovo motore.
create or replace function public.recompute_urban_area_autonomy()
returns void
language plpgsql
security definer
set search_path to 'public'
as $$
begin
  perform public.recompute_clusters();
end;
$$;

revoke execute on function public.recompute_urban_area_autonomy() from public, anon, authenticated;


-- =====================================================================
-- FILE: 20260601090200_c_quality_scoring.sql
-- =====================================================================
-- =====================================================================
-- ReToken redesign — BLOCCO 3 : scoring di qualita (no piu volume grezzo)
-- =====================================================================
-- score = BASE[ruolo] * reliability_mult * counterpart_decay * freshness_bonus
-- - reliability_mult: riusa get_user_reliability (affidabilita conta)
-- - counterpart_decay: rendimenti decrescenti morbidi sulla stessa coppia (anti-collusion)
-- - freshness_bonus: una tantum al primo scambio in assoluto tra due utenti
-- I cap di velocita e il flag suspicious restano come rete anti-bot.

-- ---------------------------------------------------------------------
-- 1. Moltiplicatore di affidabilita ∈ [0.6, 1.2] (1.0 neutro per i nuovi)
-- ---------------------------------------------------------------------
create or replace function public.reliability_mult(p_user_id uuid)
returns numeric
language plpgsql
stable
security definer
set search_path to 'public'
as $$
declare
  v_completed integer;
  v_failed integer;
  v_rate numeric;
begin
  select (publisher_completed + claimer_completed),
         (publisher_failed + claimer_failed)
    into v_completed, v_failed
  from public.get_user_reliability(p_user_id);

  -- Nessuno storico con esito -> neutro (i nuovi non sono penalizzati)
  if coalesce(v_completed,0) + coalesce(v_failed,0) = 0 then
    return 1.0;
  end if;

  v_rate := v_completed::numeric / (v_completed + v_failed);   -- 0..1
  -- mappa lineare 0->0.6, 1->1.2
  return round(0.6 + 0.6 * v_rate, 4);
end;
$$;

-- ---------------------------------------------------------------------
-- 2. award_points : cooldown a coppia rimosso (lo gestisce il decay), cap giornaliero alzato
-- ---------------------------------------------------------------------
create or replace function public.award_points(
  p_user_id uuid,
  p_kind text,
  p_points integer,
  p_claim_id uuid default null,
  p_counterpart_id uuid default null
) returns void
language plpgsql security definer set search_path = public
as $$
declare
  v_today_count int;
  v_month text := to_char(now(), 'YYYY-MM');
begin
  if p_user_id is null or p_points = 0 then return; end if;

  -- Cap anti-bot: max 8 eventi positivi/giorno (ora 1 evento per scambio, non piu 2).
  if p_points > 0 then
    select count(*) into v_today_count
    from point_events
    where user_id = p_user_id
      and points > 0
      and created_at::date = current_date;
    if v_today_count >= 8 then return; end if;
  end if;

  insert into point_events (user_id, counterpart_id, claim_id, kind, points, month_key)
  values (p_user_id, p_counterpart_id, p_claim_id, p_kind, p_points, v_month);

  -- user_profiles.points = specchio del punteggio del MESE corrente
  -- (azzerato da finalize_monthly_winners al cambio mese).
  insert into user_profiles (user_id, points)
  values (p_user_id, greatest(0, p_points))
  on conflict (user_id) do update
    set points = greatest(0, user_profiles.points + p_points),
        updated_at = now();
end;
$$;

revoke execute on function public.award_points(uuid, text, integer, uuid, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. handle_claim_points : punteggio composito di qualita
-- ---------------------------------------------------------------------
create or replace function public.handle_claim_points()
returns trigger
language plpgsql security definer set search_path = public
as $$
declare
  v_owner uuid;
  v_first_exchange boolean;
  v_prior_pairs int;
  v_decay numeric;
  v_fresh numeric;
  v_owner_pts int;
  v_claimer_pts int;
  c_base_owner   numeric := 10;
  c_base_claimer numeric := 12;
begin
  if (TG_OP = 'UPDATE') and OLD.status is distinct from NEW.status then
    select user_id into v_owner from items where id = NEW.item_id;

    if NEW.status = 'completed' then
      -- primo scambio in assoluto tra i due?
      select not exists (
        select 1 from point_events
        where ((user_id = v_owner and counterpart_id = NEW.claimer_id)
            or (user_id = NEW.claimer_id and counterpart_id = v_owner))
          and points > 0
      ) into v_first_exchange;

      -- scambi gia premiati tra questa coppia nel mese corrente (per il decay)
      select count(*) into v_prior_pairs
      from point_events
      where ((user_id = v_owner and counterpart_id = NEW.claimer_id)
          or (user_id = NEW.claimer_id and counterpart_id = v_owner))
        and points > 0
        and month_key = to_char(now(), 'YYYY-MM');

      -- rendimenti decrescenti: 1, 1/2, 1/3 ... sulla stessa coppia nel mese
      v_decay := 1.0 / (1 + v_prior_pairs);
      v_fresh := case when v_first_exchange then 1.25 else 1.0 end;

      v_owner_pts := greatest(1,
        round(c_base_owner   * public.reliability_mult(v_owner)        * v_decay * v_fresh));
      v_claimer_pts := greatest(1,
        round(c_base_claimer * public.reliability_mult(NEW.claimer_id) * v_decay * v_fresh));

      perform public.award_points(v_owner, 'pickup_completed', v_owner_pts, NEW.id, NEW.claimer_id);
      perform public.award_points(NEW.claimer_id, 'claim_completed', v_claimer_pts, NEW.id, v_owner);

    elsif NEW.status = 'cancelled' and NEW.cancellation_reason = 'owner_no_response' then
      -- deterrente immediato; l'affidabilita penalizza anche nel lungo periodo
      perform public.award_points(v_owner, 'penalty_no_response', -10, NEW.id, NEW.claimer_id);
    end if;
  end if;
  return NEW;
end;
$$;

-- il trigger trg_claim_points esiste gia (after update on claims) e resta valido


-- =====================================================================
-- FILE: 20260601090300_d_leaderboard_reads.sql
-- =====================================================================
-- =====================================================================
-- ReToken redesign — BLOCCO 3 : letture classifica (tie-break equo)
-- =====================================================================
-- Ordinamento: punti DESC, poi controparti distinte DESC (premia la rete reale),
-- poi attivita piu recente DESC. L'eta dell'account NON e' piu un fattore
-- (fix INC-2: i nuovi competono alla pari).

-- ---------------------------------------------------------------------
-- get_monthly_leaderboard : aggiunge metriche di qualita all'ordinamento
-- ---------------------------------------------------------------------
create or replace function public.get_monthly_leaderboard(
  p_urban_area_id uuid default null,
  p_month_key text default null,
  p_limit int default 50
) returns table(user_id uuid, display_name text, country text, urban_area_id uuid, points integer)
language sql stable security definer set search_path = public
as $$
  with month as (select coalesce(p_month_key, to_char(now(),'YYYY-MM')) as m)
  select
    up.user_id,
    up.display_name,
    up.country,
    up.urban_area_id,
    coalesce(sum(pe.points)::int, 0) as points
  from user_profiles up
  left join point_events pe
    on pe.user_id = up.user_id
   and pe.month_key = (select m from month)
   and pe.suspicious = false
  where up.banned_at is null
    and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
  group by up.user_id, up.display_name, up.country, up.urban_area_id
  having coalesce(sum(pe.points)::int, 0) > 0
  order by points desc,
           count(distinct pe.counterpart_id) desc,   -- rete di controparti distinte
           max(pe.created_at) desc                    -- attivita piu recente
  limit greatest(1, least(p_limit, 200));
$$;

-- ---------------------------------------------------------------------
-- get_user_monthly_rank : stesso tie-break, confronto a tuple
-- ---------------------------------------------------------------------
create or replace function public.get_user_monthly_rank(
  p_user_id uuid,
  p_urban_area_id uuid default null,
  p_month_key text default null
) returns integer
language plpgsql stable security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now(),'YYYY-MM'));
  v_my_pts int;
  v_my_cp int;
  v_my_last timestamptz;
  v_better int;
begin
  select coalesce(sum(points)::int, 0),
         count(distinct counterpart_id),
         max(created_at)
    into v_my_pts, v_my_cp, v_my_last
  from point_events
  where user_id = p_user_id and month_key = v_month and suspicious = false;

  if v_my_pts <= 0 then return null; end if;

  with totals as (
    select up.user_id,
           coalesce(sum(pe.points)::int, 0) as pts,
           count(distinct pe.counterpart_id) as cp,
           max(pe.created_at) as last_at
    from user_profiles up
    left join point_events pe
      on pe.user_id = up.user_id
     and pe.month_key = v_month
     and pe.suspicious = false
    where up.banned_at is null
      and (p_urban_area_id is null or up.urban_area_id = p_urban_area_id)
    group by up.user_id
  )
  select count(*)::int into v_better
  from totals t
  where t.user_id <> p_user_id
    and (
      t.pts > v_my_pts
      or (t.pts = v_my_pts and t.cp > v_my_cp)
      or (t.pts = v_my_pts and t.cp = v_my_cp and t.last_at > v_my_last)
    );

  return v_better + 1;
end;
$$;


-- =====================================================================
-- FILE: 20260601090400_e_rewards_fixes_cron.sql
-- =====================================================================
-- =====================================================================
-- ReToken redesign — BLOCCHI 1+3+4+5 : fix coerenza, reward deflazionario, cron
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. confirm_pickup : rimuove il +100 legacy (INC-1) + registra il sink reale
-- ---------------------------------------------------------------------
-- I punti sono gestiti SOLO da handle_claim_points (via point_events). Qui si
-- registra il token bruciato nel ledger token_burns (base del pool premi).
create or replace function public.confirm_pickup(p_claim_id uuid, p_user_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_claim claims%ROWTYPE;
  v_owner_id uuid;
  v_lat double precision;
  v_lng double precision;
  v_is_subscriber boolean;
  v_area uuid;
begin
  select * into v_claim from claims where id = p_claim_id and status = 'pending';
  if v_claim.id is null then
    raise exception 'claim_not_found';
  end if;

  if p_user_id != v_claim.claimer_id then
    raise exception 'unauthorized';
  end if;

  select user_id, latitude, longitude into v_owner_id, v_lat, v_lng
  from items where id = v_claim.item_id;

  -- chiusura scambio (fa scattare trg_claim_points -> punteggio di qualita)
  update claims set status = 'completed', updated_at = now() where id = p_claim_id;
  update items  set status = 'claimed',  updated_at = now() where id = v_claim.item_id;

  -- annulla eventuali claim in coda (oggetto non piu disponibile, nessuna colpa loro)
  update claims
     set status = 'cancelled',
         cancellation_reason = 'queue_clear',
         updated_at = now()
   where item_id = v_claim.item_id and status = 'queued';

  -- registra il token bruciato (solo se il claimer NON e' premium: i premium non bruciano token)
  v_is_subscriber := public.has_active_subscription(v_claim.claimer_id, 'sandbox')
                  or public.has_active_subscription(v_claim.claimer_id, 'live');
  if not v_is_subscriber then
    -- area dove e' avvenuto lo scambio: cella dell'oggetto, fallback area del claimer
    select urban_area_id into v_area from zones where cell = public.geo_cell(v_lat, v_lng);
    if v_area is null then
      select urban_area_id into v_area from user_profiles where user_id = v_claim.claimer_id;
    end if;

    insert into token_burns (month_key, urban_area_id, user_id, claim_id, amount)
    values (to_char(now(),'YYYY-MM'), v_area, v_claim.claimer_id, p_claim_id, 1);
  end if;
end;
$function$;

-- ---------------------------------------------------------------------
-- 2. finalize_monthly_winners : reward DEFLAZIONARIO ancorato ai token bruciati
-- ---------------------------------------------------------------------
-- Pool(area) = floor(0.5 * token_bruciati)         -> sempre < token spesi (deflazionario)
-- Eccezione: aree quasi inattive -> base garantito ai top5 [3,2,1,1,1] (incentivo partecipazione)
-- Distribuzione proporzionale allo score dei top 10.
create or replace function public.finalize_monthly_winners(p_month_key text default null)
returns integer
language plpgsql security definer set search_path = public
as $$
declare
  v_month text := coalesce(p_month_key, to_char(now() - interval '1 day','YYYY-MM'));
  v_is_scheduled boolean := (p_month_key is null);
  v_count int := 0;
  c_beta numeric := 0.5;          -- fattore deflazionario (rilascio <= 50% del bruciato)
  c_base int[] := array[3,2,1,1,1];
  c_base_total int := 8;
  a record;
  w record;
  v_net_burned int;
  v_pool int;
  v_sum_pts int;
  v_tokens int;
begin
  if exists (select 1 from monthly_winners where month_key = v_month) then
    return 0;
  end if;

  -- una riga per ogni area autonoma
  for a in select id from urban_areas where status = 'autonomous' loop

    -- sink reale dell'area nel mese
    select coalesce(sum(amount),0) into v_net_burned
    from token_burns where month_key = v_month and urban_area_id = a.id;

    v_pool := floor(c_beta * v_net_burned);

    -- somma punteggi dei top 10 (per la ripartizione proporzionale)
    select coalesce(sum(points),0) into v_sum_pts
    from public.get_monthly_leaderboard(a.id, v_month, 10);

    if v_sum_pts <= 0 then
      continue;  -- nessun classificato in quest'area
    end if;

    for w in
      select user_id, points,
             row_number() over (order by points desc) as rnk
      from public.get_monthly_leaderboard(a.id, v_month, 10)
    loop
      if v_pool >= c_base_total then
        -- AREA ATTIVA: ripartizione proporzionale (totale = pool < bruciato). Top5 min 1.
        v_tokens := floor(v_pool::numeric * w.points / v_sum_pts);
        if w.rnk <= 5 then v_tokens := greatest(v_tokens, 1); end if;
      else
        -- AREA QUASI INATTIVA: solo base garantito ai top5 (eccezione inflazionaria limitata)
        v_tokens := case when w.rnk <= 5 then c_base[w.rnk] else 0 end;
      end if;

      if v_tokens <= 0 then continue; end if;

      insert into monthly_winners (month_key, urban_area_id, rank, user_id, points, tokens_awarded)
      values (v_month, a.id, w.rnk, w.user_id, w.points, v_tokens);

      insert into user_tokens (user_id, balance)
      values (w.user_id, v_tokens)
      on conflict (user_id) do update
        set balance = user_tokens.balance + v_tokens, updated_at = now();

      insert into notifications (user_id, type, content, link)
      values (w.user_id, 'monthly_winner',
        'Classifica mensile: ' || w.rnk || '° posto nella tua Urban Area. Hai ricevuto ' || v_tokens || ' token.',
        '/leaderboard');

      v_count := v_count + 1;
    end loop;
  end loop;

  -- nuovo mese: azzera lo specchio mensile user_profiles.points (point_events resta come storico)
  -- solo per l'esecuzione schedulata di inizio mese, non per ricalcoli manuali.
  if v_is_scheduled then
    update user_profiles set points = 0, updated_at = now() where points <> 0;
  end if;

  return v_count;
end;
$$;

revoke execute on function public.finalize_monthly_winners(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- 3. Scheduling (fix BUG-2) : i job mensili/giornalieri ora girano davvero
-- ---------------------------------------------------------------------
create extension if not exists pg_cron;

do $$ begin perform cron.unschedule('recompute-clusters'); exception when others then null; end $$;
do $$ begin perform cron.unschedule('finalize-monthly-winners'); exception when others then null; end $$;

-- Clustering ogni notte alle 03:30 (ricostruisce aree + assegna urban_area_id agli utenti)
select cron.schedule('recompute-clusters', '30 3 * * *',
  $$ select public.recompute_clusters(); $$);

-- Chiusura classifica + premi il 1° di ogni mese alle 00:05 (mese precedente)
select cron.schedule('finalize-monthly-winners', '5 0 1 * *',
  $$ select public.finalize_monthly_winners(); $$);

-- ---------------------------------------------------------------------
-- 4. Primo popolamento immediato (cosi la classifica per-area non nasce vuota)
-- ---------------------------------------------------------------------
select public.recompute_clusters();

