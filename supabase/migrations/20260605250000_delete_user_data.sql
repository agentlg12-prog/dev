-- BUG-29: account deletion left all user data orphaned.
-- `delete-account` cancels Stripe then calls auth.admin.deleteUser(), but no
-- public table has an ON DELETE CASCADE FK to auth.users, so deleting the auth
-- user orphaned the profile, items, claims, messages, points, tokens, etc. —
-- they stayed in the DB and publicly visible (privacy/GDPR + functional bug:
-- orphaned items remained claimable, orphaned profiles showed on the leaderboard).
--
-- Fix: a SECURITY DEFINER function that erases all of a user's rows, called by
-- delete-account BEFORE deleteUser. Deletion order leverages the existing
-- within-public CASCADEs (items -> claims/messages/likes/questions).

create or replace function public.delete_user_data(p_user_id uuid)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
begin
  if p_user_id is null then
    raise exception 'invalid_user';
  end if;

  -- Items the user owns -> cascades their claims, messages, likes, questions.
  delete from public.items where user_id = p_user_id;

  -- The user's own activity on OTHER people's items.
  delete from public.claims where claimer_id = p_user_id;       -- cascades messages on those claims
  delete from public.messages where sender_id = p_user_id;
  delete from public.item_likes where user_id = p_user_id;
  delete from public.item_watchers where user_id = p_user_id;
  delete from public.item_questions where asker_id = p_user_id;

  -- Moderation / appeals tied to the user.
  delete from public.moderation_appeals where user_id = p_user_id;
  delete from public.moderation_decisions where user_id = p_user_id;
  delete from public.message_moderation_decisions where user_id = p_user_id;

  -- Notifications / push devices / economy / points.
  delete from public.notifications where user_id = p_user_id;
  delete from public.device_tokens where user_id = p_user_id;
  delete from public.point_events where user_id = p_user_id;
  delete from public.token_burns where user_id = p_user_id;
  delete from public.monthly_winners where user_id = p_user_id;

  -- Billing / balances / roles / profile (last).
  delete from public.subscriptions where user_id = p_user_id;
  delete from public.user_tokens where user_id = p_user_id;
  delete from public.user_roles where user_id = p_user_id;
  delete from public.user_profiles where user_id = p_user_id;
end;
$function$;

revoke all on function public.delete_user_data(uuid) from public, anon, authenticated;
grant execute on function public.delete_user_data(uuid) to service_role;

-- Clean up pre-existing orphan rows (a user was already deleted under the old
-- flow, leaving e.g. 1 orphan notification).
delete from public.notifications n
where not exists (select 1 from auth.users u where u.id = n.user_id);
