-- BUG-15 (HIGH): the user_profiles UPDATE policy is USING (auth.uid() = user_id)
-- with NO column restriction, and authenticated has a table-wide UPDATE grant.
-- A user could therefore UPDATE any column of their own profile row directly via
-- the REST API: self-unban (banned_at = null), inflate points (leaderboard +
-- monthly-winner rewards), or reset premium_last_unlock_at (bypass daily limit).
--
-- BUG-12 (privacy): banned_at/banned_by/banned_reason/premium_last_unlock_at were
-- granted SELECT to all authenticated users table-wide, and the public-read RLS
-- policy is USING(true) — so any logged-in user could read anyone's ban reason /
-- last-unlock time.
--
-- Fix both with column-level privileges (RLS gates rows; column GRANTs gate
-- columns). Sensitive columns stay writable only via SECURITY DEFINER functions
-- (claim_item, confirm_pickup/triggers, admin_set_user_ban, recompute_clusters…)
-- which bypass these grants.

-- Writes: restrict to safe, user-owned profile fields.
revoke insert, update on public.user_profiles from anon, authenticated;
grant insert (user_id, display_name, country, avatar_url, urban_area_id)
  on public.user_profiles to authenticated;
grant update (display_name, country, avatar_url, urban_area_id)
  on public.user_profiles to authenticated;

-- Reads: stop leaking moderation/private columns. Admins read ban info via
-- get_admin_user_stats (SECURITY DEFINER); owners read their own premium unlock
-- time via the function below.
revoke select (banned_at, banned_by, banned_reason, premium_last_unlock_at)
  on public.user_profiles from anon, authenticated;

create or replace function public.get_my_premium_last_unlock()
returns timestamptz
language sql
stable
security definer
set search_path = public
as $$
  select premium_last_unlock_at from public.user_profiles where user_id = auth.uid()
$$;

revoke execute on function public.get_my_premium_last_unlock() from anon;
grant execute on function public.get_my_premium_last_unlock() to authenticated;
