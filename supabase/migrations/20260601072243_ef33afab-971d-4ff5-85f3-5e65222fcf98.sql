
-- Remove permissive client-side write policies on user_tokens.
-- All legitimate writes go through SECURITY DEFINER functions
-- (add_user_tokens, claim_item, cancel_claim, expire_pending_claims,
-- promote_next_claim, finalize_monthly_winners) which use the table
-- owner's privileges and bypass RLS.
DROP POLICY IF EXISTS "Users can insert their own token balance" ON public.user_tokens;
DROP POLICY IF EXISTS "Users can update their own token balance" ON public.user_tokens;

REVOKE INSERT, UPDATE, DELETE ON public.user_tokens FROM anon, authenticated;
