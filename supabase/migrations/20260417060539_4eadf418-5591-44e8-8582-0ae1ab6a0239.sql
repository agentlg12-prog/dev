
-- Notifications table
CREATE TABLE public.notifications (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  type TEXT NOT NULL,
  content TEXT NOT NULL,
  link TEXT,
  item_id UUID,
  claim_id UUID,
  actor_id UUID,
  read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_notifications_user_created ON public.notifications(user_id, created_at DESC);
CREATE INDEX idx_notifications_user_unread ON public.notifications(user_id) WHERE read = false;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own notifications"
ON public.notifications FOR SELECT
USING (auth.uid() = user_id);

CREATE POLICY "Users can update their own notifications"
ON public.notifications FOR UPDATE
USING (auth.uid() = user_id);

CREATE POLICY "Users can delete their own notifications"
ON public.notifications FOR DELETE
USING (auth.uid() = user_id);

CREATE POLICY "Authenticated can create notifications"
ON public.notifications FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER TABLE public.notifications REPLICA IDENTITY FULL;

-- Trigger: claim request
CREATE OR REPLACE FUNCTION public.notify_claim_request()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_title TEXT;
BEGIN
  SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = NEW.item_id;
  IF v_owner IS NOT NULL AND v_owner <> NEW.claimer_id THEN
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
    VALUES (v_owner, 'claim_request', 'Nuova richiesta di ritiro per "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id, NEW.id, NEW.claimer_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_claim_request
AFTER INSERT ON public.claims
FOR EACH ROW EXECUTE FUNCTION public.notify_claim_request();

-- Trigger: like received
CREATE OR REPLACE FUNCTION public.notify_like_received()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_title TEXT;
BEGIN
  SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = NEW.item_id;
  IF v_owner IS NOT NULL AND v_owner <> NEW.user_id THEN
    INSERT INTO notifications (user_id, type, content, link, item_id, actor_id)
    VALUES (v_owner, 'like_received', 'Nuovo mi piace su "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id, NEW.user_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_like_received
AFTER INSERT ON public.item_likes
FOR EACH ROW EXECUTE FUNCTION public.notify_like_received();

-- Trigger: public question
CREATE OR REPLACE FUNCTION public.notify_public_question()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_title TEXT;
BEGIN
  SELECT user_id, title INTO v_owner, v_title FROM items WHERE id = NEW.item_id;
  IF v_owner IS NOT NULL THEN
    INSERT INTO notifications (user_id, type, content, link, item_id)
    VALUES (v_owner, 'public_question', 'Nuova domanda su "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_public_question
AFTER INSERT ON public.item_questions
FOR EACH ROW EXECUTE FUNCTION public.notify_public_question();

-- Trigger: private message
CREATE OR REPLACE FUNCTION public.notify_private_message()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_owner UUID; v_claimer UUID; v_title TEXT; v_recipient UUID;
BEGIN
  SELECT i.user_id, c.claimer_id, i.title
    INTO v_owner, v_claimer, v_title
  FROM claims c JOIN items i ON i.id = c.item_id
  WHERE c.id = NEW.claim_id;

  v_recipient := CASE WHEN NEW.sender_id = v_owner THEN v_claimer ELSE v_owner END;

  IF v_recipient IS NOT NULL AND v_recipient <> NEW.sender_id THEN
    INSERT INTO notifications (user_id, type, content, link, item_id, claim_id, actor_id)
    VALUES (v_recipient, 'private_message', 'Nuovo messaggio su "' || v_title || '"',
      '/item/' || NEW.item_id, NEW.item_id, NEW.claim_id, NEW.sender_id);
  END IF;
  RETURN NEW;
END; $$;

CREATE TRIGGER trg_notify_private_message
AFTER INSERT ON public.messages
FOR EACH ROW EXECUTE FUNCTION public.notify_private_message();
