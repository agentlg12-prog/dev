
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
