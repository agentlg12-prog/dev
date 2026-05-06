
-- Device tokens table
CREATE TABLE public.device_tokens (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  token TEXT NOT NULL,
  platform TEXT NOT NULL CHECK (platform IN ('ios','android','web')),
  last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, token)
);

CREATE INDEX idx_device_tokens_user ON public.device_tokens(user_id);

ALTER TABLE public.device_tokens ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own device tokens" ON public.device_tokens
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users insert own device tokens" ON public.device_tokens
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users update own device tokens" ON public.device_tokens
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users delete own device tokens" ON public.device_tokens
  FOR DELETE USING (auth.uid() = user_id);

-- Enable pg_net for async HTTP from triggers
CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

-- Trigger function: call edge function on new notification
CREATE OR REPLACE FUNCTION public.dispatch_push_notification()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  v_url TEXT;
  v_anon TEXT;
BEGIN
  v_url := 'https://iwgmannkhgmccnsmttqo.supabase.co/functions/v1/send-push-notification';
  v_anon := 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3Z21hbm5raGdtY2Nuc210dHFvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYxMjAwNjgsImV4cCI6MjA5MTY5NjA2OH0.Q-uUlDDtu8b-hrW4ppWwXJgCjZC2SW4bPkxZvA_JC4Y';
  PERFORM net.http_post(
    url := v_url,
    headers := jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_anon),
    body := jsonb_build_object(
      'notification_id', NEW.id,
      'user_id', NEW.user_id,
      'type', NEW.type,
      'content', NEW.content,
      'link', NEW.link
    )
  );
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_dispatch_push
AFTER INSERT ON public.notifications
FOR EACH ROW EXECUTE FUNCTION public.dispatch_push_notification();
