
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
