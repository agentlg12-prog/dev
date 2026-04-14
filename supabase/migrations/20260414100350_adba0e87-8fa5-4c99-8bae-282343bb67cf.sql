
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
