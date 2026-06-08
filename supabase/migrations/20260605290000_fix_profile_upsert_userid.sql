-- Regression from BUG-15: the user_profiles UPDATE column grant excluded user_id,
-- but supabase-js .upsert() always sends user_id in the payload, so PostgREST runs
-- INSERT ... ON CONFLICT (user_id) DO UPDATE SET user_id = excluded.user_id, ... .
-- Updating the user_id column without the grant => 42501 permission denied, which
-- broke every profile re-save (avatar regenerate/upload, name/country edit, and the
-- first-login auto-create when a row already existed) with "Errore aggiornando…".
--
-- Grant UPDATE on user_id, and add a WITH CHECK so a user can still only ever set it
-- to their OWN id (can't reassign/hijack a profile). The sensitive columns
-- (points, banned_*, premium_last_unlock_at, id, created_at) remain ungranted for
-- UPDATE, so they stay writable only via SECURITY DEFINER functions.

grant update (user_id) on public.user_profiles to authenticated;

drop policy if exists "Users can update own profile" on public.user_profiles;
create policy "Users can update own profile"
  on public.user_profiles for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
