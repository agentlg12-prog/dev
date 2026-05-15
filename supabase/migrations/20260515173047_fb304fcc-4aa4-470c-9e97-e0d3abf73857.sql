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