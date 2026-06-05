-- Remove the unused WebRTC call feature. CallContext (the only consumer of these
-- tables) was dead code — never mounted in the app (no CallProvider/useCall). No
-- DB function or trigger references these tables. Drop them and their policies.

drop table if exists public.call_signals cascade;
drop table if exists public.call_blocks cascade;
