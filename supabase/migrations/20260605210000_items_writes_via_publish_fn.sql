-- BUG-25: item moderation was client-side only — a user could insert/update items
-- directly via the REST API, bypassing moderate-item and publishing prohibited
-- content. Route publish/edit through the `publish-item` edge function (service
-- role) which moderates then writes. Remove the direct user INSERT/UPDATE policies
-- on items. Kept: owner DELETE (Profile), SELECT policies, and the SECURITY
-- DEFINER status-change RPCs (claim_item, cancel_claim, confirm_pickup,
-- expire_pending_claims, promote_next_claim, republish_item) which bypass RLS.

drop policy if exists "Authenticated users can create items" on public.items;
drop policy if exists "Owners can update their items" on public.items;
