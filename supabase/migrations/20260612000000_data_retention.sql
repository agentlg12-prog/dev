-- P1-13: Data retention policy — pg_cron jobs to purge old data per GDPR art. 5(1)(e)
--
-- Retention periods:
--   notifications         : 12 months
--   moderation_decisions  : 24 months (regulatory interest)
--   message_moderation    : 24 months (cascade from moderation_decisions)
--   claims (completed)    : 12 months after completion
--   items (claimed/expired): 12 months after status change
--   email queue / dlq     : 72 hours
--   cron job_run_details  : 90 days
--   item_locations        : 30 days after item claimed/cancelled (exact coords)
--   point_events          : keep forever (leaderboard history)

create extension if not exists pg_cron;

-- -------------------------------------------------------
-- 1. Notifications older than 12 months
-- -------------------------------------------------------
create or replace function public.purge_old_notifications()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from notifications
     where created_at < now() - interval '12 months'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_old_notifications() from public, anon, authenticated;

-- -------------------------------------------------------
-- 2. Moderation decisions older than 24 months
--       (cascade handles message_moderation_decisions)
-- -------------------------------------------------------
create or replace function public.purge_old_moderation_decisions()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from moderation_decisions
     where decided_at < now() - interval '24 months'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_old_moderation_decisions() from public, anon, authenticated;

-- -------------------------------------------------------
-- 3. Completed/cancelled/rejected claims older than 12 months
-- -------------------------------------------------------
create or replace function public.purge_old_claims()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from claims
     where status in ('completed', 'cancelled', 'rejected')
       and updated_at < now() - interval '12 months'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_old_claims() from public, anon, authenticated;

-- -------------------------------------------------------
-- 4. Claimed/expired items older than 12 months
--       (cascade handles item_likes, item_watchers, item_questions)
-- -------------------------------------------------------
create or replace function public.purge_old_items()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from items
     where status in ('claimed', 'expired')
       and updated_at < now() - interval '12 months'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_old_items() from public, anon, authenticated;

-- -------------------------------------------------------
-- 5. Email queue & DLQ older than 72 hours
-- -------------------------------------------------------
create or replace function public.purge_email_queue()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint := 0;
  v_sub bigint;
begin
  with d as (delete from transactional_emails where created_at < now() - interval '72 hours' returning 1)
  select count(*) into v_sub from d; v_count := v_count + v_sub;

  with d as (delete from transactional_emails_dlq where created_at < now() - interval '72 hours' returning 1)
  select count(*) into v_sub from d; v_count := v_count + v_sub;

  with d as (delete from auth_emails where created_at < now() - interval '72 hours' returning 1)
  select count(*) into v_sub from d; v_count := v_count + v_sub;

  with d as (delete from auth_emails_dlq where created_at < now() - interval '72 hours' returning 1)
  select count(*) into v_sub from d; v_count := v_count + v_sub;

  return v_count;
end;
$$;
revoke execute on function public.purge_email_queue() from public, anon, authenticated;

-- -------------------------------------------------------
-- 6. Cron job_run_details older than 90 days
-- -------------------------------------------------------
create or replace function public.purge_cron_history()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from cron.job_run_details
     where start_time < now() - interval '90 days'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_cron_history() from public, anon, authenticated;

-- -------------------------------------------------------
-- 7. item_locations (exact coords) 30 days after item claimed/cancelled
-- -------------------------------------------------------
create or replace function public.purge_old_item_locations()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from item_locations
     using items
     where item_locations.item_id = items.id
       and items.status in ('claimed', 'cancelled', 'expired')
       and items.updated_at < now() - interval '30 days'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_old_item_locations() from public, anon, authenticated;

-- -------------------------------------------------------
-- Schedule: daily at 04:30 UTC
-- -------------------------------------------------------
do $$ begin
  perform cron.unschedule('retention-notifications');
  perform cron.unschedule('retention-moderation');
  perform cron.unschedule('retention-claims');
  perform cron.unschedule('retention-items');
  perform cron.unschedule('retention-email-queue');
  perform cron.unschedule('retention-cron-history');
  perform cron.unschedule('retention-item-locations');
exception when others then null;
end $$;

select cron.schedule('retention-notifications',  '30 4 * * *', $$ select public.purge_old_notifications(); $$);
select cron.schedule('retention-moderation',      '30 4 * * *', $$ select public.purge_old_moderation_decisions(); $$);
select cron.schedule('retention-claims',          '30 4 * * *', $$ select public.purge_old_claims(); $$);
select cron.schedule('retention-items',           '30 4 * * *', $$ select public.purge_old_items(); $$);
select cron.schedule('retention-email-queue',     '30 4 * * *', $$ select public.purge_email_queue(); $$);
select cron.schedule('retention-cron-history',    '30 4 * * *', $$ select public.purge_cron_history(); $$);
select cron.schedule('retention-item-locations',  '30 4 * * *', $$ select public.purge_old_item_locations(); $$);
