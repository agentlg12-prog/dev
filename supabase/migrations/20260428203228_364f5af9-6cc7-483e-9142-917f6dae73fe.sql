CREATE TABLE public.moderation_decisions (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  item_id UUID,
  allowed BOOLEAN NOT NULL,
  category TEXT,
  reason TEXT,
  title TEXT,
  description TEXT,
  item_category TEXT,
  image_count INTEGER NOT NULL DEFAULT 0,
  model TEXT,
  degraded BOOLEAN NOT NULL DEFAULT false,
  latency_ms INTEGER,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_moderation_decisions_user ON public.moderation_decisions(user_id, created_at DESC);
CREATE INDEX idx_moderation_decisions_allowed ON public.moderation_decisions(allowed, created_at DESC);
CREATE INDEX idx_moderation_decisions_category ON public.moderation_decisions(category) WHERE allowed = false;

ALTER TABLE public.moderation_decisions ENABLE ROW LEVEL SECURITY;

-- Users can view their own moderation history
CREATE POLICY "Users can view own moderation decisions"
ON public.moderation_decisions
FOR SELECT
USING (auth.uid() = user_id);

-- Only the edge function (service role) writes decisions; no client INSERT/UPDATE/DELETE policies needed.
CREATE POLICY "Service role manages moderation decisions"
ON public.moderation_decisions
FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');