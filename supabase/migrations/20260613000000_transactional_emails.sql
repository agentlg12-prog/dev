-- Transactional emails (TODO §4): notification → email fan-out.
--
-- Mirrors the push pipeline (trg_dispatch_push → send-push-notification):
-- an AFTER INSERT trigger on notifications calls the send-transactional-email
-- edge function via pg_net for the high-value notification types only
-- (new claim request, pickup reminders, purchase confirmation).
--
-- The edge function authenticates the request by re-loading the notification
-- row ("proof of trigger"), checks the suppression list, dedups by
-- notification id and sends via Resend. No DB-side secrets needed: the
-- function uses its auto-injected service-role env + RESEND_API_KEY.
--
-- The keys_purchased notification itself is inserted by the payments-webhook
-- edge function on checkout.session.completed.

CREATE OR REPLACE FUNCTION public.dispatch_email_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_url TEXT;
  v_anon TEXT;
BEGIN
  -- Email only the notification types worth reaching the inbox for
  -- (TODO §4: nuova richiesta/claim, promemoria ritiro, conferma acquisto).
  IF NEW.type NOT IN (
    'claim_request',
    'pickup_reminder_day1',
    'pickup_reminder_day2',
    'keys_purchased',
    'premium_renewal_reminder'
  ) THEN
    RETURN NEW;
  END IF;

  v_url := 'https://kwqdyfdqxccuwgxxgoyr.supabase.co/functions/v1/send-transactional-email';
  v_anon := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imt3cWR5ZmRxeGNjdXdneHhnb3lyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODAyNDQzODcsImV4cCI6MjA5NTgyMDM4N30.Aq23nB6iU7Tr5_WREK_KedxmgBIrI3O8C1raX4US5V0';
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_anon),
    body := jsonb_build_object('notification_id', NEW.id)
  );
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  -- Never block the notification insert because of email plumbing.
  RAISE WARNING 'dispatch_email_notification failed for notification %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_dispatch_email ON public.notifications;
CREATE TRIGGER trg_dispatch_email
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.dispatch_email_notification();
