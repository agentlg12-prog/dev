-- 1) Admin role infrastructure
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'moderator', 'user');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

CREATE POLICY "Users can view own roles"
ON public.user_roles FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins manage roles"
ON public.user_roles FOR ALL
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- 2) Message moderation decisions (chat pubblica + privata)
CREATE TABLE IF NOT EXISTS public.message_moderation_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  surface text NOT NULL CHECK (surface IN ('public_question', 'public_answer', 'private_chat')),
  filter_kind text NOT NULL CHECK (filter_kind IN ('contact', 'inappropriate')),
  reason text,
  content_snippet text,
  item_id uuid,
  claim_id uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.message_moderation_decisions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own message decisions"
ON public.message_moderation_decisions FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Service role manages message decisions"
ON public.message_moderation_decisions FOR ALL
USING (auth.role() = 'service_role')
WITH CHECK (auth.role() = 'service_role');

CREATE INDEX IF NOT EXISTS idx_msg_mod_user ON public.message_moderation_decisions(user_id, created_at DESC);

-- 3) Unified appeals table (works for both item & message decisions)
CREATE TABLE IF NOT EXISTS public.moderation_appeals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  decision_kind text NOT NULL CHECK (decision_kind IN ('item', 'message')),
  decision_id uuid NOT NULL,
  user_message text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewer_id uuid,
  reviewer_note text,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.moderation_appeals ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users view own appeals"
ON public.moderation_appeals FOR SELECT
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Users create own appeals"
ON public.moderation_appeals FOR INSERT
WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Admins update appeals"
ON public.moderation_appeals FOR UPDATE
USING (public.has_role(auth.uid(), 'admin'))
WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE INDEX IF NOT EXISTS idx_appeals_user ON public.moderation_appeals(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_appeals_status ON public.moderation_appeals(status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_appeals_unique_decision
  ON public.moderation_appeals(decision_kind, decision_id, user_id);

CREATE TRIGGER update_appeals_updated_at
BEFORE UPDATE ON public.moderation_appeals
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();