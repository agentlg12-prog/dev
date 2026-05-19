CREATE OR REPLACE FUNCTION public.send_pickup_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r RECORD;
  v_owner uuid;
  v_title text;
  v_hours_left numeric;
  v_count integer := 0;
BEGIN
  FOR r IN
    SELECT id, item_id, claimer_id, expires_at
    FROM claims
    WHERE status = 'pending'
      AND expires_at IS NOT NULL
      AND expires_at > now()
  LOOP
    SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = r.item_id;
    IF v_owner IS NULL THEN
      CONTINUE;
    END IF;

    v_hours_left := EXTRACT(EPOCH FROM (r.expires_at - now())) / 3600.0;

    -- Reminder 1: ~24h after request (≈48h remaining out of 72h). Send when 36-60h remaining.
    IF v_hours_left <= 60 AND v_hours_left > 36 THEN
      IF NOT EXISTS (
        SELECT 1 FROM notifications
        WHERE user_id = v_owner AND claim_id = r.id AND type = 'pickup_reminder_day1'
      ) THEN
        INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
        VALUES (
          v_owner,
          'pickup_reminder_day1',
          'È passato 1 giorno dalla richiesta di ritiro per "' || v_title || '". Ti restano 2 giorni per rispondere.',
          '/item/' || r.item_id,
          r.item_id,
          r.id,
          r.claimer_id
        );
        v_count := v_count + 1;
      END IF;
    END IF;

    -- Reminder 2: ~48h after request (≈24h remaining). Send when 12-36h remaining.
    IF v_hours_left <= 36 AND v_hours_left > 12 THEN
      IF NOT EXISTS (
        SELECT 1 FROM notifications
        WHERE user_id = v_owner AND claim_id = r.id AND type = 'pickup_reminder_day2'
      ) THEN
        INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
        VALUES (
          v_owner,
          'pickup_reminder_day2',
          'Manca solo 1 giorno prima che il ritiro per "' || v_title || '" scada e fallisca. Rispondi ora!',
          '/item/' || r.item_id,
          r.item_id,
          r.id,
          r.claimer_id
        );
        v_count := v_count + 1;
      END IF;
    END IF;
  END LOOP;
  RETURN v_count;
END;
$$;

-- Schedule reminders every 15 minutes
DO $$
BEGIN
  PERFORM cron.unschedule('send-pickup-reminders');
EXCEPTION WHEN OTHERS THEN
  NULL;
END $$;

SELECT cron.schedule(
  'send-pickup-reminders',
  '*/15 * * * *',
  $$ SELECT public.send_pickup_reminders(); $$
);