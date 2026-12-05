-- HIGHEND TECH admin operations: city-based delivery fees and expense ledger
create table if not exists public.shipping_rates (
 id uuid primary key default gen_random_uuid(),
 city text not null unique,
 fee numeric(10,2) not null check (fee >= 0),
 is_active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create table if not exists public.store_expenses (
 id uuid primary key default gen_random_uuid(),
 expense_date date not null default current_date,
 label text not null,
 category text not null default 'other',
 amount numeric(10,2) not null check (amount >= 0),
 note text,
 created_at timestamptz not null default now(),
 created_by uuid references auth.users(id)
);
alter table public.shipping_rates enable row level security;
alter table public.store_expenses enable row level security;
revoke all on public.shipping_rates, public.store_expenses from anon;
grant select, insert, update, delete on public.shipping_rates, public.store_expenses to authenticated;
drop policy if exists "Shipping rates admin all" on public.shipping_rates;
create policy "Shipping rates admin all" on public.shipping_rates for all to authenticated using (private.is_store_admin()) with check (private.is_store_admin());
drop policy if exists "Store expenses admin all" on public.store_expenses;
create policy "Store expenses admin all" on public.store_expenses for all to authenticated using (private.is_store_admin()) with check (private.is_store_admin());
