-- Error tracking: lightweight client error logging table.
-- Frontend errors are posted here by the ErrorBoundary.
-- A daily cron job checks for cron failures and sends an email alert via Resend.

-- Client errors table
create table if not exists public.client_errors (
  id bigserial primary key,
  user_id uuid,
  error_message text not null,
  error_stack text,
  url text,
  user_agent text,
  created_at timestamptz not null default now()
);

-- Index for recent errors
create index if not exists idx_client_errors_created
  on public.client_errors (created_at desc);

-- RLS: allow insert from authenticated users only
alter table public.client_errors enable row level security;

drop policy if exists "insert own errors" on public.client_errors;
create policy "insert own errors" on public.client_errors
  for insert
  to authenticated
  with check (user_id = auth.uid() or user_id is null);

-- Admin can read all errors
drop policy if exists "admin read errors" on public.client_errors;
create policy "admin read errors" on public.client_errors
  for select
  to authenticated
  using (
    exists (
      select 1 from public.user_roles
      where user_id = auth.uid() and role = 'admin'
    )
  );

-- Cron alerting: check for cron job failures in the last 24 hours
-- and send an email alert via Resend (if any failures found).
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

  -- Send email alert via Resend
  v_resend_key := current_setting('app.resend_api_key', true);
  v_admin_email := current_setting('app.admin_email', true);

  if v_resend_key is null or v_resend_key = '' or v_admin_email is null or v_admin_email = '' then
    -- Settings not configured, log and return
    raise notice 'Cron failures detected (%) but alerting not configured (set app.resend_api_key and app.admin_email)', v_count;
    return v_count;
  end if;

  -- Build the failure details
  select json_agg(json_build_object(
    'job_name', jrd.job_name,
    'start_time', jrd.start_time,
    'error', jrd.error
  )) into v_body
  from cron.job_run_details jrd
  where jrd.start_time > now() - interval '24 hours'
    and jrd.status = 'failed'
  limit 10;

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
    )::text
  );

  return v_count;
end;
$$;
revoke execute on function public.check_cron_failures() from public, anon, authenticated;

-- Schedule: daily at 06:00 UTC (after all nightly jobs have run)
select cron.schedule('check-cron-failures', '0 6 * * *', $$ select public.check_cron_failures(); $$);

-- Purge client errors older than 30 days
create or replace function public.purge_client_errors()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from public.client_errors
     where created_at < now() - interval '30 days'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_client_errors() from public, anon, authenticated;

select cron.schedule('purge-client-errors', '0 5 * * *', $$ select public.purge_client_errors(); $$);
