-- Allow the public storefront to read active city delivery fees only.
-- The admin policy remains restricted to authenticated store administrators.
grant select on table public.shipping_rates to anon;
drop policy if exists "Public active shipping rates read" on public.shipping_rates;
create policy "Public active shipping rates read"
on public.shipping_rates
for select
to anon
using (is_active = true);
