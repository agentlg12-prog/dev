-- -------------------------------------------------------
-- Cron alerting: read config from Supabase Vault instead of GUC
--
-- Supabase no longer allows `ALTER DATABASE postgres SET app.*`
-- (the postgres role is not superuser): setting `app.resend_api_key` /
-- `app.admin_email` fails with `42501: permission denied to set parameter`.
--
-- Fix: read the alerting config from Vault (the same mechanism the project
-- already uses for `email_queue_service_role_key`). The values are stored
-- out-of-band via `vault.create_secret(...)` from the SQL editor — they are
-- NOT committed here. A fallback to the old GUC is kept for backwards compat
-- so nothing breaks if a GUC was ever set.
--
-- One-time setup (run in the Supabase SQL editor, with real values):
--   select vault.create_secret('<RESEND_API_KEY>', 'resend_api_key');
--   select vault.create_secret('<ADMIN_EMAIL>',    'admin_email');
-- To rotate later: select vault.update_secret(id, '<new value>')  (lookup id
--   via `select id from vault.secrets where name = 'resend_api_key'`).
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

  -- Read alerting config from Vault (fall back to GUC for backwards compat)
  select decrypted_secret into v_resend_key
  from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  select decrypted_secret into v_admin_email
  from vault.decrypted_secrets where name = 'admin_email' limit 1;

  if v_resend_key is null or v_resend_key = '' then
    v_resend_key := current_setting('app.resend_api_key', true);
  end if;
  if v_admin_email is null or v_admin_email = '' then
    v_admin_email := current_setting('app.admin_email', true);
  end if;

  if v_resend_key is null or v_resend_key = '' or v_admin_email is null or v_admin_email = '' then
    raise notice 'Cron failures detected (%) but alerting not configured (store resend_api_key and admin_email in Vault)', v_count;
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
