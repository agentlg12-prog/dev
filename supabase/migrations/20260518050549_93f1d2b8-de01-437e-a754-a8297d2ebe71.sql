
-- Admin SELECT policies
CREATE POLICY "Admins can view all items" ON public.items
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all claims" ON public.claims
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all notifications" ON public.notifications
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE POLICY "Admins can view all moderation decisions" ON public.moderation_decisions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- message_moderation_decisions already has admin via existing "users view own" policy

-- KPI dashboard
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_kpis()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  SELECT jsonb_build_object(
    'users_total', (SELECT count(*) FROM user_profiles),
    'users_new_7d', (SELECT count(*) FROM user_profiles WHERE created_at > now() - interval '7 days'),
    'users_new_30d', (SELECT count(*) FROM user_profiles WHERE created_at > now() - interval '30 days'),
    'items_total', (SELECT count(*) FROM items),
    'items_available', (SELECT count(*) FROM items WHERE status = 'available'),
    'items_in_negotiation', (SELECT count(*) FROM items WHERE status = 'in_negotiation'),
    'items_claimed', (SELECT count(*) FROM items WHERE status = 'claimed'),
    'items_withdrawn', (SELECT count(*) FROM items WHERE status = 'withdrawn'),
    'items_pickup_failed', (SELECT count(*) FROM items WHERE status = 'pickup_failed'),
    'claims_pending', (SELECT count(*) FROM claims WHERE status = 'pending'),
    'claims_queued', (SELECT count(*) FROM claims WHERE status = 'queued'),
    'claims_completed', (SELECT count(*) FROM claims WHERE status = 'completed'),
    'claims_cancelled', (SELECT count(*) FROM claims WHERE status = 'cancelled'),
    'appeals_pending', (SELECT count(*) FROM moderation_appeals WHERE status = 'pending'),
    'items_blocked_7d', (SELECT count(*) FROM moderation_decisions WHERE allowed = false AND created_at > now() - interval '7 days'),
    'messages_blocked_7d', (SELECT count(*) FROM message_moderation_decisions WHERE created_at > now() - interval '7 days')
  ) INTO r;

  RETURN r;
END;
$$;

-- Daily signups and items
CREATE OR REPLACE FUNCTION public.get_admin_daily_stats(p_days int DEFAULT 30)
RETURNS TABLE(day date, signups int, items_published int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  RETURN QUERY
  WITH d AS (
    SELECT generate_series(
      (now() - (p_days || ' days')::interval)::date,
      now()::date,
      '1 day'::interval
    )::date AS day
  )
  SELECT
    d.day,
    COALESCE((SELECT count(*)::int FROM user_profiles up WHERE up.created_at::date = d.day), 0) AS signups,
    COALESCE((SELECT count(*)::int FROM items i WHERE i.created_at::date = d.day), 0) AS items_published
  FROM d
  ORDER BY d.day;
END;
$$;

-- Message moderation breakdown by filter_kind
CREATE OR REPLACE FUNCTION public.get_admin_message_block_stats(p_days int DEFAULT 30)
RETURNS TABLE(filter_kind text, surface text, total int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;

  RETURN QUERY
  SELECT m.filter_kind, m.surface, count(*)::int AS total
  FROM message_moderation_decisions m
  WHERE m.created_at > now() - (p_days || ' days')::interval
  GROUP BY m.filter_kind, m.surface
  ORDER BY total DESC;
END;
$$;

-- Paginated user stats
CREATE OR REPLACE FUNCTION public.get_admin_user_stats(p_limit int DEFAULT 50, p_offset int DEFAULT 0, p_search text DEFAULT NULL)
RETURNS TABLE(
  user_id uuid,
  display_name text,
  avatar_url text,
  country text,
  points int,
  created_at timestamptz,
  is_admin boolean,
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

-- Grant/revoke admin role (admin only)
CREATE OR REPLACE FUNCTION public.set_user_admin_role(p_user_id uuid, p_grant boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'unauthorized';
  END IF;
  IF p_user_id = auth.uid() AND NOT p_grant THEN
    RAISE EXCEPTION 'cannot_remove_own_admin';
  END IF;
  IF p_grant THEN
    INSERT INTO public.user_roles (user_id, role) VALUES (p_user_id, 'admin')
    ON CONFLICT (user_id, role) DO NOTHING;
  ELSE
    DELETE FROM public.user_roles WHERE user_id = p_user_id AND role = 'admin';
  END IF;
END;
$$;
