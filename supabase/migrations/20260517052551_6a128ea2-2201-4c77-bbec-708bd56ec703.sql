ALTER TABLE public.item_questions ADD COLUMN IF NOT EXISTS asker_id uuid;

CREATE INDEX IF NOT EXISTS idx_item_questions_asker_created
  ON public.item_questions (asker_id, created_at DESC);

DROP POLICY IF EXISTS "Anyone authenticated can ask questions" ON public.item_questions;

CREATE POLICY "Anyone authenticated can ask questions"
ON public.item_questions
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL AND auth.uid() = asker_id);