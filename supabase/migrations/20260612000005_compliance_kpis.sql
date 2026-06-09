-- P2-22: Compliance KPI RPC for admin dashboard
-- Adds a new RPC that returns GDPR/DSA compliance metrics

create or replace function public.get_admin_compliance_kpis()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  v_total_consents int;
  v_consents_30d int;
  v_total_requests int;
  v_requests_30d int;
  v_avg_appeal_hours numeric;
  v_moderation_total int;
  v_moderation_motivated int;
  v_orphan_records int;
  v_dpa_coverage numeric;
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'unauthorized';
  end if;

  -- Consent metrics (from consent_log table)
  select count(*) into v_total_consents
  from public.consent_log;

  select count(*) into v_consents_30d
  from public.consent_log
  where created_at > now() - interval '30 days';

  -- Data subject requests (export + delete)
  select count(*) into v_total_requests
  from public.stripe_processed_events
  where type in ('data_export.requested', 'data_deletion.requested');

  select count(*) into v_requests_30d
  from public.stripe_processed_events
  where type in ('data_export.requested', 'data_deletion.requested')
    and processed_at > now() - interval '30 days';

  -- Appeal resolution time (hours)
  select avg(extract(epoch from (resolved_at - created_at)) / 3600)
    into v_avg_appeal_hours
  from public.moderation_appeals
  where status != 'pending'
    and resolved_at is not null
    and created_at > now() - interval '30 days';

  -- Moderation decisions with reasoning
  select count(*) into v_moderation_total
  from public.moderation_decisions
  where created_at > now() - interval '30 days';

  select count(*) into v_moderation_motivated
  from public.moderation_decisions
  where created_at > now() - interval '30 days'
    and reason is not null
    and reason != '';

  -- Orphan records check (user_profiles without auth.users)
  select count(*) into v_orphan_records
  from public.user_profiles up
  where not exists (
    select 1 from auth.users au where au.id = up.user_id
  );

  -- DPA coverage (% of providers with DPA signed)
  -- This is a manual counter updated via app config
  v_dpa_coverage := 0; -- placeholder, updated manually

  select jsonb_build_object(
    'consents_total', v_total_consents,
    'consents_30d', v_consents_30d,
    'dsar_total', v_total_requests,
    'dsar_30d', v_requests_30d,
    'avg_appeal_hours', round(v_avg_appeal_hours::numeric, 1),
    'moderation_total_30d', v_moderation_total,
    'moderation_motivated_30d', v_moderation_motivated,
    'moderation_motivated_pct', case when v_moderation_total > 0
      then round((v_moderation_motivated::numeric / v_moderation_total) * 100, 1)
      else 100.0 end,
    'orphan_records', v_orphan_records,
    'dpa_coverage_pct', v_dpa_coverage
  ) into r;

  return r;
end;
$$;

revoke execute on function public.get_admin_compliance_kpis() from public, anon;
grant execute on function public.get_admin_compliance_kpis() to authenticated;
