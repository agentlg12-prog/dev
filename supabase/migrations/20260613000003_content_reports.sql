-- P1-10 — Notice & Action (DSA art. 16) + Statement of Reasons (DSA art. 17).
--
-- 1) public.content_reports: segnalazioni di contenuti illeciti di terzi
--    (annunci + Q&A pubblica). Le scritture passano dalla edge function
--    report-content (service role) per rate-limit + validazione + dedup, quindi
--    NON c'è policy client INSERT: l'utente può solo leggere le proprie.
-- 2) RPC action_content_report(): l'admin chiude una segnalazione; su 'remove'
--    nasconde il contenuto, crea una moderation_decisions appellabile e recapita
--    lo statement of reasons all'autore (notifica moderation_action → email).
-- 3) items_status_check: aggiunto 'removed' (la SELECT pubblica già mostra solo
--    available/in_negotiation, quindi un item 'removed' sparisce dal feed).
-- 4) dispatch_email_notification(): 'moderation_action' entra nella whitelist
--    dei type che generano un'email transazionale.

-- ---------------------------------------------------------------------------
-- 1) Tabella segnalazioni
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.content_reports (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id     uuid NOT NULL,
  target_type     text NOT NULL CHECK (target_type IN ('item', 'question')),
  target_id       uuid NOT NULL,
  item_id         uuid,                      -- annuncio di contesto (per le question = item padre)
  reason_category text NOT NULL CHECK (reason_category IN (
    'illegal_goods', 'drugs_weapons', 'counterfeit', 'hate_violence',
    'sexual_content', 'personal_data', 'fraud_scam', 'other'
  )),
  description     text,
  status          text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'actioned', 'dismissed')),
  reviewer_id     uuid,
  reviewer_note   text,
  reviewed_at     timestamptz,
  created_at      timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;

-- L'utente vede le proprie segnalazioni; l'admin vede tutto.
CREATE POLICY "Users view own reports"
ON public.content_reports FOR SELECT
USING (auth.uid() = reporter_id OR public.has_role(auth.uid(), 'admin'));

-- Solo il service role scrive (via edge function report-content / RPC).
CREATE POLICY "Service role manages reports"
ON public.content_reports FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_content_reports_status
  ON public.content_reports(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_content_reports_reporter
  ON public.content_reports(reporter_id, created_at DESC);
-- Anti-spam: una sola segnalazione per (utente, contenuto).
CREATE UNIQUE INDEX IF NOT EXISTS idx_content_reports_unique
  ON public.content_reports(reporter_id, target_type, target_id);

-- ---------------------------------------------------------------------------
-- 2) items.status: nuovo valore 'removed' (rimozione per moderazione)
-- ---------------------------------------------------------------------------
ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_status_check;
ALTER TABLE public.items ADD CONSTRAINT items_status_check
  CHECK (status = ANY (ARRAY[
    'available'::text, 'in_negotiation'::text, 'claimed'::text,
    'completed'::text, 'expired'::text, 'cancelled'::text, 'removed'::text
  ]));

-- ---------------------------------------------------------------------------
-- 3) RPC: chiusura segnalazione da parte dell'admin + statement of reasons
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.action_content_report(
  p_report_id uuid,
  p_action    text,     -- 'remove' | 'dismiss'
  p_note      text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_report       public.content_reports%ROWTYPE;
  v_author_id    uuid;
  v_title        text;
  v_decision_id  uuid;
  v_reason       text;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'not authorized';
  END IF;
  IF p_action NOT IN ('remove', 'dismiss') THEN
    RAISE EXCEPTION 'invalid action %', p_action;
  END IF;

  SELECT * INTO v_report FROM public.content_reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'report not found';
  END IF;
  IF v_report.status <> 'pending' THEN
    RAISE EXCEPTION 'report already handled';
  END IF;

  IF p_action = 'dismiss' THEN
    UPDATE public.content_reports
      SET status = 'dismissed', reviewer_id = auth.uid(),
          reviewer_note = p_note, reviewed_at = now()
      WHERE id = p_report_id;
    RETURN;
  END IF;

  -- p_action = 'remove': individua autore + titolo del contenuto segnalato.
  IF v_report.target_type = 'item' THEN
    SELECT user_id, title INTO v_author_id, v_title
      FROM public.items WHERE id = v_report.target_id;
    IF v_author_id IS NOT NULL THEN
      UPDATE public.items SET status = 'removed' WHERE id = v_report.target_id;
    END IF;
  ELSIF v_report.target_type = 'question' THEN
    SELECT q.asker_id, i.title INTO v_author_id, v_title
      FROM public.item_questions q
      JOIN public.items i ON i.id = q.item_id
      WHERE q.id = v_report.target_id;
    -- Oscura il testo della domanda mantenendo la riga (audit trail).
    UPDATE public.item_questions
      SET content = '[rimosso dalla moderazione]'
      WHERE id = v_report.target_id;
  END IF;

  UPDATE public.content_reports
    SET status = 'actioned', reviewer_id = auth.uid(),
        reviewer_note = p_note, reviewed_at = now()
    WHERE id = p_report_id;

  -- Statement of reasons: record decisione appellabile + notifica all'autore.
  IF v_author_id IS NOT NULL THEN
    v_reason := 'Contenuto rimosso a seguito di una segnalazione, dopo revisione di un moderatore. '
             || 'Categoria: ' || v_report.reason_category || '. '
             || 'Decisione presa da un moderatore umano (non automatizzata). '
             || 'Puoi presentare ricorso entro 14 giorni dalla pagina Ricorsi.';

    INSERT INTO public.moderation_decisions
      (user_id, item_id, allowed, category, reason, title)
    VALUES
      (v_author_id, v_report.item_id, false, v_report.reason_category, v_reason, v_title)
    RETURNING id INTO v_decision_id;

    INSERT INTO public.notifications (user_id, type, content, link, item_id)
    VALUES (
      v_author_id, 'moderation_action',
      'Un tuo contenuto'
        || CASE WHEN v_title IS NOT NULL THEN ' ("' || v_title || '")' ELSE '' END
        || ' è stato rimosso a seguito di una segnalazione, dopo revisione di un moderatore. '
        || 'Motivo: ' || v_report.reason_category || '. '
        || 'Puoi presentare ricorso entro 14 giorni dalla pagina Ricorsi del tuo profilo.',
      '/appeals',
      v_report.item_id
    );
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.action_content_report(uuid, text, text) FROM public, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.action_content_report(uuid, text, text) TO authenticated;
COMMENT ON FUNCTION public.action_content_report(uuid, text, text) IS
  'Admin-only: chiude una content_reports; su remove nasconde il contenuto, crea una moderation_decisions appellabile e recapita lo statement of reasons (DSA art. 17) all''autore.';

-- ---------------------------------------------------------------------------
-- 4) Email fan-out: 'moderation_action' entra nella whitelist dei type emailati
-- ---------------------------------------------------------------------------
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
  IF NEW.type NOT IN (
    'claim_request',
    'pickup_reminder_day1',
    'pickup_reminder_day2',
    'keys_purchased',
    'moderation_action'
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
  RAISE WARNING 'dispatch_email_notification failed for notification %: %', NEW.id, SQLERRM;
  RETURN NEW;
END;
$$;
