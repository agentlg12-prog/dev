-- Area M deep re-check: four tables carry an `item_id` with NO foreign key to
-- items, so deleting an item (via delete_user_data on account deletion, OR a
-- normal owner item-delete through the items DELETE RLS policy) orphaned their
-- rows — other users' watcher rows and dangling item links on notifications /
-- moderation logs.
--
-- Add the missing FKs. All four are currently orphan-free, so the constraints
-- validate cleanly. item_watchers is meaningless without its item -> CASCADE;
-- notifications / moderation logs should survive the item -> SET NULL (drop the
-- dead link, keep the row). The columns chosen for SET NULL are all nullable.

alter table public.item_watchers
  add constraint item_watchers_item_id_fkey
  foreign key (item_id) references public.items(id) on delete cascade;

alter table public.notifications
  add constraint notifications_item_id_fkey
  foreign key (item_id) references public.items(id) on delete set null;

alter table public.moderation_decisions
  add constraint moderation_decisions_item_id_fkey
  foreign key (item_id) references public.items(id) on delete set null;

alter table public.message_moderation_decisions
  add constraint message_moderation_decisions_item_id_fkey
  foreign key (item_id) references public.items(id) on delete set null;
