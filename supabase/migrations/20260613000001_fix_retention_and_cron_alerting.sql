-- Fixes for three nightly maintenance functions that crash against the REAL
-- schema of their target objects (found by the simulator, sim/, replaying the
-- production migration chain on PGlite — see docs/TODO.md §8).
--
--   1. purge_old_moderation_decisions()  — filtered on a non-existent column
--   2. check_cron_failures()             — selected non-existent pg_cron columns
--   3. purge_email_queue()               — treated pgmq queues as plain tables
--
-- All three are `create or replace` of already-deployed functions: signatures
-- and grants are unchanged, so this migration only corrects the bodies.

-- -------------------------------------------------------
-- 1. moderation_decisions retention
--    BUG: filtered on `decided_at`, but the column is `created_at`
--    (see 20260428203228_*.sql) → job crashed every night at 04:30.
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
     where created_at < now() - interval '24 months'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_old_moderation_decisions() from public, anon, authenticated;

-- -------------------------------------------------------
-- 2. cron failure alerting
--    BUG: selected jrd.job_name and jrd.error, which do not exist in
--    cron.job_run_details. The real columns are jobid (→ join cron.job for
--    the name) and return_message. The job_name/error select crashed the
--    job at 06:00 every day, so the alerting cron itself never ran — and so
--    never reported its own failure.
--    Also fixes the `limit 10` which previously limited the 1-row aggregate
--    instead of the rows being aggregated.
-- -------------------------------------------------------
create or replace function public.check_cron_failures()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
  v_resend_key text;
  v_admin_email text;
  v_body json;
begin
  -- Count failed cron runs in the last 24 hours
  select count(*) into v_count
  from cron.job_run_details
  where start_time > now() - interval '24 hours'
    and status = 'failed';

  if v_count = 0 then
    return 0;
  end if;

  -- Send email alert via Resend (skip gracefully if not configured)
  v_resend_key := current_setting('app.resend_api_key', true);
  v_admin_email := current_setting('app.admin_email', true);

  if v_resend_key is null or v_resend_key = '' or v_admin_email is null or v_admin_email = '' then
    raise notice 'Cron failures detected (%) but alerting not configured (set app.resend_api_key and app.admin_email)', v_count;
    return v_count;
  end if;

  -- Build the failure details (real pg_cron columns: jobname via join, return_message)
  select json_agg(row_to_json(t)) into v_body
  from (
    select j.jobname        as job_name,
           jrd.start_time   as start_time,
           jrd.return_message as error
    from cron.job_run_details jrd
    join cron.job j using (jobid)
    where jrd.start_time > now() - interval '24 hours'
      and jrd.status = 'failed'
    order by jrd.start_time desc
    limit 10
  ) t;

  -- Call Resend API
  perform net.http_post(
    url := 'https://api.resend.com/emails',
    headers := json_build_object(
      'Authorization', 'Bearer ' || v_resend_key,
      'Content-Type', 'application/json'
    )::jsonb,
    body := json_build_object(
      'from', 'alerts@rekey.city',
      'to', v_admin_email,
      'subject', format('[RE-KEY] %s cron failure(s) in last 24h', v_count),
      'html', format('<p>%s cron job(s) failed in the last 24 hours.</p><pre>%s</pre>', v_count, v_body)
    )::jsonb
  );

  return v_count;
end;
$$;
revoke execute on function public.check_cron_failures() from public, anon, authenticated;

-- -------------------------------------------------------
-- 3. email queue retention
--    BUG: deleted from `transactional_emails` / `auth_emails` (+ _dlq) as if
--    they were plain tables, but pgmq stores each queue in its own table
--    `pgmq.q_<queue>` (messages timestamped by `enqueued_at`, not created_at).
--    The job crashed with `relation "transactional_emails" does not exist`.
--    Rewritten to purge the real pgmq message tables, guarded by to_regclass
--    so a missing/never-created queue is a no-op instead of an error. The
--    queues are dormant today (email is sent directly, not enqueued), so this
--    is normally a 0-row no-op; it stops the nightly crash and is correct once
--    a queue worker is adopted.
-- -------------------------------------------------------
create or replace function public.purge_email_queue()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint := 0;
  v_sub   bigint;
  v_queue text;
  v_tbl   text;
begin
  foreach v_queue in array array[
    'transactional_emails', 'transactional_emails_dlq',
    'auth_emails', 'auth_emails_dlq'
  ] loop
    v_tbl := to_regclass('pgmq.q_' || v_queue);
    if v_tbl is null then
      continue; -- queue never created / dropped → nothing to purge
    end if;
    execute format(
      'with d as (delete from %s where enqueued_at < now() - interval ''72 hours'' returning 1) select count(*) from d',
      v_tbl
    ) into v_sub;
    v_count := v_count + coalesce(v_sub, 0);
  end loop;
  return v_count;
end;
$$;
revoke execute on function public.purge_email_queue() from public, anon, authenticated;
