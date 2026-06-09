-- Rate limiting table for public/expensive edge functions.
-- Uses a simple sliding-window counter per IP per function.
-- Cleaned up daily by pg_cron.

create table if not exists public.rate_limits (
  id bigserial primary key,
  function_name text not null,
  client_ip inet not null,
  called_at timestamptz not null default now()
);

-- Index for fast lookups
create index if not exists idx_rate_limits_fn_ip_ts
  on public.rate_limits (function_name, client_ip, called_at);

-- Function to check rate limit: returns true if allowed, false if exceeded.
-- window_seconds: the sliding window in seconds
-- max_calls: maximum calls allowed in the window
create or replace function public.check_rate_limit(
  p_function_name text,
  p_client_ip inet,
  p_window_seconds int default 60,
  p_max_calls int default 10
)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  v_count int;
begin
  -- Count calls in the sliding window
  select count(*) into v_count
  from public.rate_limits
  where function_name = p_function_name
    and client_ip = p_client_ip
    and called_at > now() - (p_window_seconds || ' seconds')::interval;

  if v_count >= p_max_calls then
    return false;
  end if;

  -- Record this call
  insert into public.rate_limits (function_name, client_ip)
  values (p_function_name, p_client_ip);

  return true;
end;
$$;
revoke execute on function public.check_rate_limit(text, inet, int, int) from public, anon;
grant execute on function public.check_rate_limit(text, inet, int, int) to authenticated;

-- Cleanup: delete entries older than 24 hours (run daily)
create or replace function public.purge_rate_limits()
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  v_count bigint;
begin
  with deleted as (
    delete from public.rate_limits
     where called_at < now() - interval '24 hours'
    returning 1
  )
  select count(*) into v_count from deleted;
  return v_count;
end;
$$;
revoke execute on function public.purge_rate_limits() from public, anon, authenticated;

-- Schedule cleanup daily at 05:00 UTC
select cron.schedule('purge-rate-limits', '0 5 * * *', $$ select public.purge_rate_limits(); $$);
