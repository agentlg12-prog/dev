-- BUG-18 (CRITICAL): the key-minting SECURITY DEFINER functions were callable by
-- end users via the REST API:
--   add_user_keys(uuid,int)   -> EXECUTE granted to `authenticated`
--   add_user_tokens(uuid,int) -> EXECUTE granted to PUBLIC (anon + authenticated)
-- So ANY user (even anonymous, for add_user_tokens) could call e.g.
--   supabase.rpc('add_user_keys', { p_user_id: <self>, p_amount: 999999 })
-- and mint themselves unlimited keys. Lock EXECUTE to service_role only.
--
-- Legitimate callers are unaffected: the Stripe webhook calls
-- credit_keys_for_stripe_event (service_role), and confirm_pickup awards the
-- publisher reward; both are SECURITY DEFINER owned by postgres, which retains
-- EXECUTE and runs the inner calls as the function owner (not the REST role).

revoke execute on function public.add_user_keys(uuid, integer)   from public, anon, authenticated;
revoke execute on function public.add_user_tokens(uuid, integer) from public, anon, authenticated;
grant  execute on function public.add_user_keys(uuid, integer)   to service_role;
grant  execute on function public.add_user_tokens(uuid, integer) to service_role;

-- BUG-17: pin search_path on add_user_tokens (was SECURITY DEFINER without one).
alter function public.add_user_tokens(uuid, integer) set search_path = public;
