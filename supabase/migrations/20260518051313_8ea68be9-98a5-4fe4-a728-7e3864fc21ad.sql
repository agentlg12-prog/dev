
ALTER TABLE public.user_profiles
  ADD COLUMN IF NOT EXISTS banned_at timestamptz,
  ADD COLUMN IF NOT EXISTS banned_reason text,
  ADD COLUMN IF NOT EXISTS banned_by uuid;

CREATE OR REPLACE FUNCTION public.is_banned(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_profiles
    WHERE user_id = _user_id AND banned_at IS NOT NULL
  );
$$;
REVOKE EXECUTE ON FUNCTION public.is_banned(uuid) FROM anon;

-- Block writes from banned users
DROP POLICY IF EXISTS "Authenticated users can create items" ON public.items;
CREATE POLICY "Authenticated users can create items" ON public.items
  FOR INSERT WITH CHECK (auth.uid() = user_id AND NOT public.is_banned(auth.uid()));

DROP POLICY IF EXISTS "Authenticated users can create claims" ON public.claims;
CREATE POLICY "Authenticated users can create claims" ON public.claims
  FOR INSERT WITH CHECK (auth.uid() = claimer_id AND NOT public.is_banned(auth.uid()));

DROP POLICY IF EXISTS "Claim participants can send messages" ON public.messages;
CREATE POLICY "Claim participants can send messages" ON public.messages
  FOR INSERT WITH CHECK (
    auth.uid() = sender_id
    AND NOT public.is_banned(auth.uid())
    AND (
      auth.uid() IN (SELECT c.claimer_id FROM claims c WHERE c.id = messages.claim_id AND c.status = 'pending')
      OR auth.uid() IN (SELECT i.user_id FROM items i JOIN claims c ON c.item_id = i.id WHERE c.id = messages.claim_id AND c.status = 'pending')
    )
  );

DROP POLICY IF EXISTS "Anyone authenticated can ask questions" ON public.item_questions;
CREATE POLICY "Anyone authenticated can ask questions" ON public.item_questions
  FOR INSERT WITH CHECK (
    auth.uid() IS NOT NULL
    AND auth.uid() = asker_id
    AND NOT public.is_banned(auth.uid())
  );

DROP POLICY IF EXISTS "Authenticated users can like" ON public.item_likes;
CREATE POLICY "Authenticated users can like" ON public.item_likes
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND NOT public.is_banned(auth.uid())
    AND auth.uid() <> (SELECT i.user_id FROM items i WHERE i.id = item_likes.item_id)
  );

-- Admin ban/unban RPC
CREATE OR REPLACE FUNCTION public.admin_set_user_ban(p_user_id uuid, p_ban boolean, p_reason text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF p_user_id = auth.uid() THEN
    RAISE EXCEPTION 'cannot_ban_self';
  END IF;
  IF p_ban THEN
    UPDATE public.user_profiles
       SET banned_at = now(), banned_reason = p_reason, banned_by = auth.uid(), updated_at = now()
     WHERE user_id = p_user_id;
  ELSE
    UPDATE public.user_profiles
       SET banned_at = NULL, banned_reason = NULL, banned_by = NULL, updated_at = now()
     WHERE user_id = p_user_id;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_ban(uuid, boolean, text) FROM anon;

-- Update get_admin_user_stats to return is_banned
DROP FUNCTION IF EXISTS public.get_admin_user_stats(int, int, text);
CREATE OR REPLACE FUNCTION public.get_admin_user_stats(p_limit int DEFAULT 50, p_offset int DEFAULT 0, p_search text DEFAULT NULL)
RETURNS TABLE(
  user_id uuid,
  display_name text,
  avatar_url text,
  country text,
  points int,
  created_at timestamptz,
  is_admin boolean,
  is_banned boolean,
  banned_reason text,
  items_published int,
  claims_completed int,
  claims_failed int,
  items_blocked int,
  messages_blocked int,
  total_count int
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_total int;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT count(*)::int INTO v_total FROM user_profiles up
  WHERE p_search IS NULL OR up.display_name ILIKE '%' || p_search || '%';

  RETURN QUERY
  SELECT
    up.user_id,
    up.display_name,
    up.avatar_url,
    up.country,
    up.points,
    up.created_at,
    public.has_role(up.user_id, 'admin') AS is_admin,
    (up.banned_at IS NOT NULL) AS is_banned,
    up.banned_reason,
    COALESCE((SELECT count(*)::int FROM items i WHERE i.user_id = up.user_id), 0),
    COALESCE((SELECT count(*)::int FROM claims c WHERE c.claimer_id = up.user_id AND c.status = 'completed'), 0),
    COALESCE((SELECT count(*)::int FROM claims c WHERE c.claimer_id = up.user_id AND c.status = 'cancelled' AND c.cancellation_reason = 'claimer_giveup'), 0),
    COALESCE((SELECT count(*)::int FROM moderation_decisions md WHERE md.user_id = up.user_id AND md.allowed = false), 0),
    COALESCE((SELECT count(*)::int FROM message_moderation_decisions mmd WHERE mmd.user_id = up.user_id), 0),
    v_total
  FROM user_profiles up
  WHERE p_search IS NULL OR up.display_name ILIKE '%' || p_search || '%'
  ORDER BY up.created_at DESC
  LIMIT p_limit OFFSET p_offset;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.get_admin_user_stats(int, int, text) FROM anon;
