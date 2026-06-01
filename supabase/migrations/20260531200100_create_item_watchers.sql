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
