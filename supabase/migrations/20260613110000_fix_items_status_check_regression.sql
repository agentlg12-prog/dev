-- BUG-34 (HIGH) — restore items.status values dropped by a regression.
--
-- 20260613000003_content_reports.sql redefined items_status_check to ADD
-- 'removed' (moderation removal) but accidentally DROPPED 'pickup_failed' and
-- 'withdrawn', which the prior constraint (20260515191117) allowed and which
-- live functions still set:
--   * expire_pending_claims()  -> items.status = 'pickup_failed'
--   * cancel_claim()           -> items.status = 'pickup_failed' / 'withdrawn'
--
-- Effect in production (since the content_reports deploy, 2026-06-11): every one
-- of those UPDATEs violates the CHECK and the whole function rolls back. So:
--   - the every-5-min `expire-pending-claims` cron crashes on each run → claims
--     whose owner never responds NEVER expire, the item stays stuck in
--     'in_negotiation' forever, and the claimer is never refunded their Key;
--   - cancel_claim throws for the paths that mark the item pickup_failed/withdrawn.
--
-- republish_item also only accepts items in ('pickup_failed','withdrawn') — dead
-- until those statuses can exist again.
--
-- Fix: redefine the constraint as the UNION of both intents (keep 'removed').
-- Found by the simulator (expire sweep raised items_status_check violation).

alter table public.items drop constraint if exists items_status_check;
alter table public.items add constraint items_status_check
  check (status = any (array[
    'available'::text,
    'in_negotiation'::text,
    'claimed'::text,
    'completed'::text,
    'expired'::text,
    'cancelled'::text,
    'pickup_failed'::text,
    'withdrawn'::text,
    'removed'::text
  ]));
