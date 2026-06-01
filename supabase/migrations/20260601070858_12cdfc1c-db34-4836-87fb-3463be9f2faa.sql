
-- 1. Notifications: only service role / definer-owned triggers can insert (table owner bypasses RLS)
DROP POLICY IF EXISTS "Authenticated can create notifications" ON public.notifications;
CREATE POLICY "Service role can create notifications"
ON public.notifications FOR INSERT TO public
WITH CHECK (auth.role() = 'service_role');

-- 2. user_profiles: prevent self-unban via column-level UPDATE grants
REVOKE UPDATE ON public.user_profiles FROM anon, authenticated;
GRANT UPDATE (display_name, avatar_url, country, urban_area_id, updated_at)
  ON public.user_profiles TO authenticated;

-- 3. user_profiles: hide sensitive columns from public reads
REVOKE SELECT ON public.user_profiles FROM anon, authenticated;
GRANT SELECT (id, user_id, display_name, avatar_url, country, points, urban_area_id, created_at, updated_at)
  ON public.user_profiles TO anon, authenticated;
-- service_role keeps full access
GRANT ALL ON public.user_profiles TO service_role;

-- 4. point_events: restrict to own rows
DROP POLICY IF EXISTS "Anyone can view point events" ON public.point_events;
CREATE POLICY "Users view their own point events"
ON public.point_events FOR SELECT TO authenticated
USING (auth.uid() = user_id OR public.has_role(auth.uid(), 'admin'));

-- 5. item_likes: restrict to authenticated users
DROP POLICY IF EXISTS "Anyone can see likes" ON public.item_likes;
CREATE POLICY "Authenticated users can see likes"
ON public.item_likes FOR SELECT TO authenticated
USING (true);

-- 6. Revoke EXECUTE on internal helper functions from anon/authenticated
REVOKE EXECUTE ON FUNCTION public.move_to_dlq(text, text, bigint, jsonb) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.delete_email(text, bigint) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.enqueue_email(text, jsonb) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.read_email_batch(text, integer, integer) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.dispatch_push_notification() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.finalize_monthly_winners(text) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.expire_pending_claims() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.send_pickup_reminders() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.recompute_urban_area_autonomy() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.add_user_tokens(uuid, integer) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.award_points(uuid, text, integer, uuid, uuid) FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.promote_next_claim(uuid) FROM anon, authenticated;

-- 7. Storage: restrict item-images bucket
DROP POLICY IF EXISTS "Item images update own" ON storage.objects;
CREATE POLICY "Item images update own"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'item-images' AND (auth.uid())::text = (storage.foldername(name))[1])
WITH CHECK (bucket_id = 'item-images' AND (auth.uid())::text = (storage.foldername(name))[1]);

-- Tighten avatars bucket UPDATE as well (defensive)
DROP POLICY IF EXISTS "Avatars update own" ON storage.objects;
CREATE POLICY "Avatars update own"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'avatars' AND (auth.uid())::text = (storage.foldername(name))[1])
WITH CHECK (bucket_id = 'avatars' AND (auth.uid())::text = (storage.foldername(name))[1]);
