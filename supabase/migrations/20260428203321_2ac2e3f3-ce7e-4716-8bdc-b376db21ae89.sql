CREATE POLICY "Users can attach own item to own decision"
ON public.moderation_decisions
FOR UPDATE
USING (auth.uid() = user_id AND item_id IS NULL)
WITH CHECK (auth.uid() = user_id);