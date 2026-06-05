-- BUG-22b: the items SELECT policy "Anyone can view available items" was
-- USING (true) — despite the name it exposed EVERY status (withdrawn,
-- pickup_failed, claimed, in_negotiation) to anyone, incl. anonymous scrapers.
-- Restrict the public view to actually-active items; owners still see all of
-- their own, claimers see items they have a claim on, admins see all.

-- SECURITY DEFINER claim check — bypasses RLS so the items policy can reference
-- claims without recursing (the claims "item owners" SELECT policy subqueries
-- items, which would otherwise create an items<->claims policy cycle).
create or replace function public.user_has_claim_on_item(p_item_id uuid)
 returns boolean
 language sql
 security definer
 set search_path to 'public'
 stable
as $function$
  select exists (
    select 1 from public.claims
    where item_id = p_item_id and claimer_id = auth.uid()
  );
$function$;
revoke all on function public.user_has_claim_on_item(uuid) from public;
grant execute on function public.user_has_claim_on_item(uuid) to anon, authenticated;

-- Replace the blanket USING(true) policy.
drop policy if exists "Anyone can view available items" on public.items;

create policy "Public can view active items"
  on public.items for select
  using (status in ('available', 'in_negotiation'));

create policy "Owners can view their own items"
  on public.items for select
  using (auth.uid() = user_id);

create policy "Claimers can view items they claimed"
  on public.items for select
  using (public.user_has_claim_on_item(id));

-- "Admins can view all items" already exists and is kept.
