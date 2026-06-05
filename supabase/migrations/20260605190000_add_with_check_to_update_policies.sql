-- Area D re-check: several UPDATE policies had USING but NO WITH CHECK. RLS USING
-- only gates which existing rows may be updated; without WITH CHECK the POST-update
-- row isn't validated, so a user could change their own row's owner column (user_id)
-- to escape ownership:
--   BUG-19 device_tokens -> reassign user_id => receive ANOTHER user's push notifs
--   BUG-20 notifications -> reassign user_id + rewrite content/link => inject a
--                           phishing notification into a victim's feed
--   BUG-21 items         -> reassign user_id => dump own/abusive items onto a victim
-- Add WITH CHECK so the updated row must still belong to the caller.

alter policy "Users update own device tokens" on public.device_tokens
  with check (auth.uid() = user_id);

alter policy "Users can update their own notifications" on public.notifications
  with check (auth.uid() = user_id);

alter policy "Owners can update their items" on public.items
  with check (auth.uid() = user_id);

-- Low: keep an answered question on an item the caller still owns.
alter policy "Item owners can answer questions" on public.item_questions
  with check (auth.uid() in (select i.user_id from items i where i.id = item_questions.item_id));
