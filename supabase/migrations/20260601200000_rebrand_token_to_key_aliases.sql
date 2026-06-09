-- Rebrand RE-TOKEN -> RE-KEY (presentation layer)
--
-- Approccio additive: NON rinominiamo tabelle/colonne/funzioni esistenti.
-- Esponiamo i nuovi nomi via views (user_keys, key_burns) e wrapper RPC
-- (add_user_keys). Questo permette al codice TypeScript di adottare il
-- nuovo lessico senza toccare lo schema sottostante o le numerose
-- funzioni plpgsql che ne dipendono.
--
-- Tabelle interessate dal brand:
--   user_tokens   -> view user_keys
--   token_burns   -> view key_burns
--   monthly_winners.tokens_awarded -> esposto come keys_awarded via view
--
-- Tutte le viste usano security_invoker = true: la RLS della tabella
-- sottostante viene applicata col permesso del chiamante, esattamente
-- come se interrogasse la tabella direttamente.
--
-- Token di sicurezza/protocollo (device_tokens, email_unsubscribe_tokens,
-- auth refresh tokens) NON sono brand e restano invariati.

begin;

-- ---------------------------------------------------------------------
-- View: user_keys (alias di user_tokens)
-- ---------------------------------------------------------------------
create or replace view public.user_keys
  with (security_invoker = true)
as
  select id, user_id, balance, created_at, updated_at
  from public.user_tokens;

comment on view public.user_keys is
  'Brand-aware alias for user_tokens. The underlying table keeps its historical name.';

grant select, insert, update, delete on public.user_keys to authenticated;
grant select on public.user_keys to anon;

-- ---------------------------------------------------------------------
-- View: key_burns (alias di token_burns)
-- ---------------------------------------------------------------------
create or replace view public.key_burns
  with (security_invoker = true)
as
  select id, month_key, urban_area_id, user_id, claim_id, amount, created_at
  from public.token_burns;

comment on view public.key_burns is
  'Brand-aware alias for token_burns. The underlying ledger keeps its historical name.';

-- token_burns non ha policy di select pubblica (dato economico interno):
-- la view eredita la stessa restrizione tramite security_invoker.

-- ---------------------------------------------------------------------
-- View: monthly_winners_keys
-- Espone tokens_awarded come keys_awarded per allineare il lessico.
-- (La tabella monthly_winners conserva il nome storico della colonna.)
-- ---------------------------------------------------------------------
create or replace view public.monthly_winners_keys
  with (security_invoker = true)
as
  select id, month_key, urban_area_id, rank, user_id, points,
         tokens_awarded as keys_awarded,
         created_at
  from public.monthly_winners;

comment on view public.monthly_winners_keys is
  'Brand-aware alias for monthly_winners. Exposes tokens_awarded as keys_awarded.';

grant select on public.monthly_winners_keys to authenticated, anon;

-- ---------------------------------------------------------------------
-- RPC: add_user_keys (wrapper di add_user_tokens)
-- ---------------------------------------------------------------------
-- L'RPC esistente add_user_tokens resta in vita per back-compat (webhook
-- Stripe gia' deployato, sessioni di pagamento in flight). I nuovi
-- chiamanti TypeScript usano add_user_keys.
-- Overload con metadata per tracciare charge_id (necessario per refund)
create or replace function public.add_user_keys(p_user_id uuid, p_amount integer, p_metadata jsonb default null)
returns void
language sql
security definer
set search_path = public
as $$
  select public.add_user_tokens(p_user_id, p_amount, p_metadata);
$$;

comment on function public.add_user_keys(uuid, integer) is
  'Brand-aware wrapper around add_user_tokens. Same semantics, same atomicity guarantees.';

revoke execute on function public.add_user_keys(uuid, integer) from public, anon;
grant execute on function public.add_user_keys(uuid, integer) to authenticated, service_role;

commit;
