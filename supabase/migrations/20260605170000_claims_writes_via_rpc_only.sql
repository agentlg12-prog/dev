-- BUG-16 (HIGH): the claims write policies let users bypass the claim economy.
--
-- "Authenticated users can create claims" allowed a direct REST insert
-- (CHECK only: claimer_id = auth.uid() AND not banned). A user could therefore
-- `insert into claims (...)` directly — bypassing claim_item entirely: free
-- unlocks (no key charged), claims on unavailable items, and arbitrary status
-- (e.g. 'completed' to trigger point/reward logic).
--
-- "Item owners can update claim status" allowed an owner to UPDATE claim rows
-- directly with NO WITH CHECK — i.e. rewrite a claim to any status.
--
-- All legitimate claim writes go through SECURITY DEFINER RPCs (claim_item,
-- cancel_claim, confirm_pickup, expire_pending_claims, promote_next_claim),
-- which bypass RLS. The frontend never writes claims directly. So remove the
-- direct user write policies; SELECT policies (claimer/owner/admin) are kept.

drop policy if exists "Authenticated users can create claims" on public.claims;
drop policy if exists "Item owners can update claim status" on public.claims;
