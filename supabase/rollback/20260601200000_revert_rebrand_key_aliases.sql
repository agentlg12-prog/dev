-- ROLLBACK del rebrand additive (20260601200000_rebrand_token_to_key_aliases.sql).
-- Rimuove le viste alias e la RPC wrapper. Le tabelle e l'RPC originali
-- (user_tokens, token_burns, monthly_winners, add_user_tokens) non sono
-- mai state toccate, quindi non c'e' nulla da ripristinare lato dati.

begin;

drop function if exists public.add_user_keys(uuid, integer);
drop view  if exists public.monthly_winners_keys;
drop view  if exists public.key_burns;
drop view  if exists public.user_keys;

commit;
