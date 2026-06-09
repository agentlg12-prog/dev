-- FK ON DELETE CASCADE hardening: ensure all tables with user_id have
-- ON DELETE CASCADE towards auth.users, so that even a manual deletion
-- from the Supabase dashboard (which bypasses delete_user_data) cleans up.
--
-- This is additive/safe: existing data has no orphans (verified during audit).

-- user_profiles: already has ON DELETE CASCADE (created with the table)
-- items: already cascades via items -> user_profiles? No, items has user_id FK directly.
-- Let's add CASCADE to all tables that reference auth.users via user_id.

-- We use DO blocks to handle each table idempotently.

-- items
alter table if exists public.items
  drop constraint if exists items_user_id_fkey;
alter table if exists public.items
  add constraint items_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- claims (claimer_id -> auth.users)
alter table if exists public.claims
  drop constraint if exists claims_claimer_id_fkey;
alter table if exists public.claims
  add constraint claims_claimer_id_fkey
  foreign key (claimer_id) references auth.users(id) on delete cascade;

-- messages (sender_id -> auth.users)
alter table if exists public.messages
  drop constraint if exists messages_sender_id_fkey;
alter table if exists public.messages
  add constraint messages_sender_id_fkey
  foreign key (sender_id) references auth.users(id) on delete cascade;

-- item_likes
alter table if exists public.item_likes
  drop constraint if exists item_likes_user_id_fkey;
alter table if exists public.item_likes
  add constraint item_likes_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- item_watchers
alter table if exists public.item_watchers
  drop constraint if exists item_watchers_user_id_fkey;
alter table if exists public.item_watchers
  add constraint item_watchers_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- item_questions (asker_id -> auth.users)
alter table if exists public.item_questions
  drop constraint if exists item_questions_asker_id_fkey;
alter table if exists public.item_questions
  add constraint item_questions_asker_id_fkey
  foreign key (asker_id) references auth.users(id) on delete cascade;

-- notifications
alter table if exists public.notifications
  drop constraint if exists notifications_user_id_fkey;
alter table if exists public.notifications
  add constraint notifications_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- device_tokens
alter table if exists public.device_tokens
  drop constraint if exists device_tokens_user_id_fkey;
alter table if exists public.device_tokens
  add constraint device_tokens_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- point_events
alter table if exists public.point_events
  drop constraint if exists point_events_user_id_fkey;
alter table if exists public.point_events
  add constraint point_events_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- token_burns
alter table if exists public.token_burns
  drop constraint if exists token_burns_user_id_fkey;
alter table if exists public.token_burns
  add constraint token_burns_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- monthly_winners
alter table if exists public.monthly_winners
  drop constraint if exists monthly_winners_user_id_fkey;
alter table if exists public.monthly_winners
  add constraint monthly_winners_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- subscriptions
alter table if exists public.subscriptions
  drop constraint if exists subscriptions_user_id_fkey;
alter table if exists public.subscriptions
  add constraint subscriptions_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- user_tokens
alter table if exists public.user_tokens
  drop constraint if exists user_tokens_user_id_fkey;
alter table if exists public.user_tokens
  add constraint user_tokens_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- user_roles
alter table if exists public.user_roles
  drop constraint if exists user_roles_user_id_fkey;
alter table if exists public.user_roles
  add constraint user_roles_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- moderation_appeals
alter table if exists public.moderation_appeals
  drop constraint if exists moderation_appeals_user_id_fkey;
alter table if exists public.moderation_appeals
  add constraint moderation_appeals_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- moderation_decisions (user_id -> auth.users)
alter table if exists public.moderation_decisions
  drop constraint if exists moderation_decisions_user_id_fkey;
alter table if exists public.moderation_decisions
  add constraint moderation_decisions_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;

-- message_moderation_decisions (user_id -> auth.users)
alter table if exists public.message_moderation_decisions
  drop constraint if exists message_moderation_decisions_user_id_fkey;
alter table if exists public.message_moderation_decisions
  add constraint message_moderation_decisions_user_id_fkey
  foreign key (user_id) references auth.users(id) on delete cascade;
