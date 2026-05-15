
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
