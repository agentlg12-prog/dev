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
