DROP POLICY IF EXISTS "Authenticated users can like" ON public.item_likes;
CREATE POLICY "Authenticated users can like"
ON public.item_likes
FOR INSERT
WITH CHECK (
  auth.uid() = user_id
  AND auth.uid() <> (SELECT i.user_id FROM public.items i WHERE i.id = item_likes.item_id)
);