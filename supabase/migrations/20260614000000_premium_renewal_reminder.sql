-- Premium renewal reminder (TODO §14 P1-16)
--
-- Daily pg_cron job: finds active Premium subscriptions whose current_period_end
-- is within the next 3 days and cancel_at_period_end = false, then inserts a
-- 'premium_renewal_reminder' notification. The existing trg_dispatch_email
-- trigger fans out to send-transactional-email → Resend.
--
-- Idempotent: uses a dedup window (3 days before period end) so re-runs are
-- no-ops (the trigger only fires on INSERT, and the RPC checks for an existing
-- reminder in the same window).

CREATE OR REPLACE FUNCTION public.send_premium_renewal_reminders()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count integer := 0;
  v_sub record;
  v_renewal_date text;
BEGIN
  FOR v_sub IN
    SELECT s.user_id, s.current_period_end, u.raw_user_meta_data->>'locale' as locale
    FROM public.subscriptions s
    JOIN auth.users u ON u.id = s.user_id
    WHERE s.status = 'active'
      AND s.cancel_at_period_end = false
      AND s.current_period_end BETWEEN now() AND now() + interval '3 days'
      AND NOT EXISTS (
        SELECT 1 FROM public.notifications n
        WHERE n.user_id = s.user_id
          AND n.type = 'premium_renewal_reminder'
          AND n.created_at > now() - interval '30 days'
      )
  LOOP
    v_renewal_date := to_char(v_sub.current_period_end AT TIME ZONE 'UTC', 'YYYY-MM-DD');

    INSERT INTO public.notifications (user_id, type, content, link)
    VALUES (
      v_sub.user_id,
      'premium_renewal_reminder',
      'Il tuo abbonamento Premium si rinnova il ' || v_renewal_date || '. Gestisci o disdici dal tuo profilo.',
      '/premium'
    );

    v_count := v_count + 1;
  END LOOP;

  RETURN v_count;
END;
$$;

COMMENT ON FUNCTION public.send_premium_renewal_reminders() IS
  'Daily: inserts premium_renewal_reminder notifications for subscriptions renewing within 3 days. Idempotent (30-day dedup).';

-- Schedule: runs daily at 09:00 UTC
SELECT cron.schedule(
  'premium-renewal-reminder',
  '0 9 * * *',
  $$ SELECT public.send_premium_renewal_reminders(); $$
);
