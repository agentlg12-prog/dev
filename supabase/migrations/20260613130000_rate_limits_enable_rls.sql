-- Security fix: enable RLS on public.rate_limits (flagged CRITICAL by Supabase advisor
-- "RLS Disabled in Public"). The table lives in the public schema and is therefore
-- exposed through PostgREST; without RLS any anon/authenticated client could read
-- client IPs or insert/delete rows directly, bypassing the rate limiter.
--
-- All legitimate access goes through public.check_rate_limit() / public.purge_rate_limits(),
-- which are SECURITY DEFINER and bypass RLS. So we enable RLS with NO policies
-- (deny-all for direct API access) and revoke direct table grants as defense-in-depth.

alter table public.rate_limits enable row level security;

-- No policies = no direct row access for anon/authenticated via PostgREST.
-- The security-definer functions continue to work because they bypass RLS.

revoke all on table public.rate_limits from anon, authenticated;
