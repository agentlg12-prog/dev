-- BUG-24: a push device token could belong to multiple users at once.
-- device_tokens is unique on (user_id, token) and its DELETE policy is scoped to
-- auth.uid() = user_id, so when user A logs out and user B logs in on the SAME
-- device, B's client can register the same FCM/APNs token but CANNOT remove A's
-- row. Pushes to A would still hit this device (B's phone) -> cross-user leak.
--
-- Fix: register the token via a SECURITY DEFINER RPC that first removes that token
-- from every OTHER user, then upserts it for the caller. A physical device token
-- now belongs to exactly one user at a time.

create or replace function public.register_device_token(p_token text, p_platform text)
 returns void
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'unauthorized';
  end if;
  if p_token is null or length(p_token) = 0 then
    raise exception 'invalid_token';
  end if;
  if p_platform not in ('ios', 'android', 'web') then
    raise exception 'invalid_platform';
  end if;

  -- Reclaim the token from any other user (device belongs to one user at a time).
  delete from public.device_tokens
  where token = p_token and user_id <> v_uid;

  insert into public.device_tokens (user_id, token, platform, last_seen_at)
  values (v_uid, p_token, p_platform, now())
  on conflict (user_id, token)
  do update set platform = excluded.platform, last_seen_at = now();
end;
$function$;

revoke all on function public.register_device_token(text, text) from public, anon;
grant execute on function public.register_device_token(text, text) to authenticated;
