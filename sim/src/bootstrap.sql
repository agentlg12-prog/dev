-- ============================================================
-- RE-KEY simulator — Supabase environment stubs for PGlite.
-- Applied BEFORE the real migrations so that:
--   * roles anon/authenticated/service_role exist for GRANT/REVOKE
--   * auth/storage/cron/pgmq/vault/net schemas exist
--   * sim.now() exists (migrations are rewritten now() -> sim.now())
-- The stubs mirror the REAL extension surfaces (column names, return
-- types) so that production SQL that would break against the real
-- extension also breaks here — that is the point of the simulation.
-- ============================================================

-- PGlite runs Postgres in WASM with a fixed stack. Keep max_stack_depth at the
-- safe 2MB: some query's recursion depth scales with row count and overruns even
-- 4MB at ~2k users, so raising it only risks a hard (uncatchable) WASM segfault.
-- At 2MB the overrun surfaces as a catchable Postgres error (54001); the runner
-- checkpoints the report every few days so the latest healthy run is always on
-- disk regardless. (See TODO §13: the failing query is itself a scalability bug.)
SET max_stack_depth = '2MB';

-- ---------- roles ----------
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END $$;

-- ---------- Supabase base grants on schema public ----------
-- In Supabase, anon/authenticated are broadly granted table privileges and RLS
-- is the real gate; migrations then REVOKE specific privileges on top of that
-- base (e.g. REVOKE INSERT/UPDATE/DELETE ON user_tokens). Reproduce the base via
-- ALTER DEFAULT PRIVILEGES *before* migrations so every table they create gets
-- it, and the migration REVOKEs land on a real grant.
GRANT USAGE ON SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated;

-- ---------- sim core: controllable clock ----------
CREATE SCHEMA IF NOT EXISTS sim;

CREATE TABLE IF NOT EXISTS sim.clock (
  id int PRIMARY KEY CHECK (id = 1),
  t  timestamptz NOT NULL
);
INSERT INTO sim.clock (id, t) VALUES (1, '2026-01-05T08:00:00+00')
ON CONFLICT (id) DO NOTHING;

-- SECURITY DEFINER so any role (incl. authenticated, via triggers) can read the
-- clock without needing direct grants on sim.clock — like the real now().
CREATE OR REPLACE FUNCTION sim.now() RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = sim, pg_catalog
AS $$ SELECT t FROM sim.clock WHERE id = 1 $$;

-- outbound HTTP calls (pg_net) are captured here instead of hitting the network
CREATE TABLE IF NOT EXISTS sim.http_log (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT sim.now(),
  url text,
  headers jsonb,
  body jsonb
);

-- simulated Stripe money movements (filled by the engine, not by SQL logic)
CREATE TABLE IF NOT EXISTS sim.payments (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL,
  user_id uuid NOT NULL,
  kind text NOT NULL,               -- 'pack' | 'sub_new' | 'sub_renewal' | 'refund'
  pack text,                        -- token_1 | token_5 | token_10 | token_20
  keys int NOT NULL DEFAULT 0,
  gross_eur numeric(10,2) NOT NULL,
  fee_eur numeric(10,2) NOT NULL,
  net_eur numeric(10,2) NOT NULL,
  stripe_event_id text,
  stripe_charge_id text
);

-- findings recorded by invariant checks / probes / cron failures
CREATE TABLE IF NOT EXISTS sim.findings (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL,
  sim_day int,
  severity text NOT NULL,           -- 'critical' | 'high' | 'medium' | 'low' | 'info'
  source text NOT NULL,             -- 'invariant' | 'probe' | 'cron' | 'action'
  code text NOT NULL,
  detail text,
  context jsonb
);

CREATE TABLE IF NOT EXISTS sim.daily_stats (
  sim_day int PRIMARY KEY,
  date date NOT NULL,
  snapshot jsonb NOT NULL
);

-- ---------- extensions schema (empty placeholder) ----------
CREATE SCHEMA IF NOT EXISTS extensions;

-- ---------- auth ----------
CREATE SCHEMA IF NOT EXISTS auth;

CREATE TABLE IF NOT EXISTS auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT sim.now()
);

CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

CREATE OR REPLACE FUNCTION auth.role() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), 'anon')
$$;

CREATE OR REPLACE FUNCTION auth.email() RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.email', true), '')
$$;

CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb
LANGUAGE sql STABLE AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;

-- ---------- storage ----------
CREATE SCHEMA IF NOT EXISTS storage;

CREATE TABLE IF NOT EXISTS storage.buckets (
  id text PRIMARY KEY,
  name text,
  public boolean DEFAULT false,
  created_at timestamptz DEFAULT sim.now()
);

CREATE TABLE IF NOT EXISTS storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text,
  name text,
  owner uuid,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT sim.now(),
  updated_at timestamptz DEFAULT sim.now()
);

CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[]
LANGUAGE sql IMMUTABLE AS $$
  SELECT (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
$$;

-- ---------- cron (pg_cron lookalike) ----------
CREATE SCHEMA IF NOT EXISTS cron;

CREATE TABLE IF NOT EXISTS cron.job (
  jobid bigserial PRIMARY KEY,
  jobname text UNIQUE,
  schedule text NOT NULL,
  command text NOT NULL,
  active boolean NOT NULL DEFAULT true
);

-- Real pg_cron columns. Deliberately NO job_name / error columns:
-- production code that selects them must fail here like it would in prod.
CREATE TABLE IF NOT EXISTS cron.job_run_details (
  jobid bigint,
  runid bigserial PRIMARY KEY,
  job_pid int,
  database text,
  username text,
  command text,
  status text,
  return_message text,
  start_time timestamptz,
  end_time timestamptz
);

CREATE OR REPLACE FUNCTION cron.schedule(job_name text, schedule text, command text)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE v_id bigint;
BEGIN
  INSERT INTO cron.job (jobname, schedule, command)
  VALUES (job_name, schedule, command)
  ON CONFLICT (jobname) DO UPDATE
    SET schedule = EXCLUDED.schedule, command = EXCLUDED.command, active = true
  RETURNING jobid INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION cron.unschedule(job_name text)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM cron.job WHERE jobname = job_name;
  RETURN FOUND;
END $$;

-- ---------- pgmq (queue lookalike) ----------
CREATE SCHEMA IF NOT EXISTS pgmq;

CREATE TABLE IF NOT EXISTS pgmq.queues (queue_name text PRIMARY KEY);

CREATE TABLE IF NOT EXISTS pgmq.q_messages (
  msg_id bigserial PRIMARY KEY,
  queue_name text NOT NULL,
  message jsonb,
  vt timestamptz NOT NULL DEFAULT sim.now(),
  enqueued_at timestamptz NOT NULL DEFAULT sim.now(),
  read_ct int NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION pgmq.create(queue_name text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = pgmq, pg_catalog AS $$
  INSERT INTO pgmq.queues (queue_name) VALUES (queue_name) ON CONFLICT DO NOTHING
$$;

CREATE OR REPLACE FUNCTION pgmq.send(queue_name text, msg jsonb)
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path = pgmq, sim, pg_catalog AS $$
  INSERT INTO pgmq.q_messages (queue_name, message) VALUES (queue_name, msg)
  RETURNING msg_id
$$;

CREATE OR REPLACE FUNCTION pgmq.read(q text, p_vt integer, p_qty integer)
RETURNS TABLE (msg_id bigint, read_ct int, enqueued_at timestamptz, vt timestamptz, message jsonb)
LANGUAGE sql SECURITY DEFINER SET search_path = pgmq, sim, pg_catalog AS $$
  WITH picked AS (
    SELECT m.msg_id FROM pgmq.q_messages m
    WHERE m.queue_name = q AND m.vt <= sim.now()
    ORDER BY m.msg_id
    LIMIT p_qty
    FOR UPDATE SKIP LOCKED
  )
  UPDATE pgmq.q_messages m
  SET vt = sim.now() + make_interval(secs => p_vt), read_ct = m.read_ct + 1
  FROM picked
  WHERE m.msg_id = picked.msg_id
  RETURNING m.msg_id, m.read_ct, m.enqueued_at, m.vt, m.message
$$;

CREATE OR REPLACE FUNCTION pgmq.delete(q text, p_msg_id bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pgmq, pg_catalog AS $$
BEGIN
  DELETE FROM pgmq.q_messages WHERE queue_name = q AND msg_id = p_msg_id;
  RETURN FOUND;
END $$;

CREATE OR REPLACE FUNCTION pgmq.archive(q text, p_msg_id bigint)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pgmq, pg_catalog AS $$
BEGIN
  DELETE FROM pgmq.q_messages WHERE queue_name = q AND msg_id = p_msg_id;
  RETURN FOUND;
END $$;

-- ---------- vault ----------
CREATE SCHEMA IF NOT EXISTS vault;

CREATE TABLE IF NOT EXISTS vault.secrets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE,
  secret text,
  created_at timestamptz DEFAULT sim.now()
);

CREATE OR REPLACE VIEW vault.decrypted_secrets AS
  SELECT id, name, secret AS decrypted_secret, created_at FROM vault.secrets;

CREATE OR REPLACE FUNCTION vault.create_secret(new_secret text, new_name text DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE v_id uuid;
BEGIN
  INSERT INTO vault.secrets (name, secret) VALUES (new_name, new_secret)
  ON CONFLICT (name) DO UPDATE SET secret = EXCLUDED.secret
  RETURNING id INTO v_id;
  RETURN v_id;
END $$;

CREATE OR REPLACE FUNCTION vault.update_secret(secret_id uuid, new_secret text)
RETURNS void LANGUAGE sql AS $$
  UPDATE vault.secrets SET secret = new_secret WHERE id = secret_id
$$;

-- ---------- net (pg_net lookalike) ----------
CREATE SCHEMA IF NOT EXISTS net;

-- SECURITY DEFINER: triggers fire this as the statement's invoker (often
-- authenticated); the real pg_net likewise needs no caller-side table grants.
CREATE OR REPLACE FUNCTION net.http_post(
  url text,
  body jsonb DEFAULT '{}'::jsonb,
  params jsonb DEFAULT '{}'::jsonb,
  headers jsonb DEFAULT '{}'::jsonb,
  timeout_milliseconds integer DEFAULT 5000
) RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path = sim, pg_catalog AS $$
  INSERT INTO sim.http_log (at, url, headers, body)
  VALUES (sim.now(), url, headers, body)
  RETURNING id
$$;

-- ---------- grants: make the managed-extension surface reachable ----------
-- Mirrors Supabase: anon/authenticated can call now(), auth.*, net.http_post,
-- pgmq.*, storage helpers — without direct access to the underlying tables
-- (which the SECURITY DEFINER stubs above handle). The "service" path in the
-- engine resets to the postgres superuser, so it needs no explicit grants.
GRANT USAGE ON SCHEMA sim, auth, storage, cron, pgmq, vault, net, extensions TO anon, authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA sim, auth, storage, cron, pgmq, vault, net TO anon, authenticated;
-- auth.users is read only by SECURITY DEFINER functions; no direct authenticated SELECT.

-- ---------- GUCs referenced by production functions ----------
SELECT set_config('app.admin_email', 'sim-admin@rekey.test', false);
SELECT set_config('app.resend_api_key', 'sim_test_key', false);
