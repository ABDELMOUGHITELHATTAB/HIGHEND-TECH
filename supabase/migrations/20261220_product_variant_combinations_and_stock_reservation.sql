-- HIGHEND TECH: composite product variants, immutable order snapshots and confirmation-based stock reservation.
create table if not exists public.product_variant_groups (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 80),
  option_type text not null default 'buttons' check (option_type in ('color','buttons','dropdown','text')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, name)
);

create table if not exists public.product_variant_options (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.product_variant_groups(id) on delete cascade,
  value text not null check (length(btrim(value)) between 1 and 100),
  color_hex text,
  image_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (group_id, value),
  check (color_hex is null or color_hex ~ '^#[0-9A-Fa-f]{6}$')
);

create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  sku text,
  price numeric(12,2) not null check (price >= 0),
  compare_at_price numeric(12,2) check (compare_at_price is null or compare_at_price >= 0),
  price_adjustment numeric(12,2) not null default 0,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  image_url text,
  selection_key text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, selection_key)
);
create unique index if not exists product_variants_product_sku_unique
  on public.product_variants(product_id, lower(sku)) where sku is not null and btrim(sku) <> '';
create index if not exists product_variants_product_stock_idx on public.product_variants(product_id, is_active, stock_quantity, sort_order);

create table if not exists public.product_variant_option_values (
  variant_id uuid not null references public.product_variants(id) on delete cascade,
  group_id uuid not null references public.product_variant_groups(id) on delete cascade,
  option_id uuid not null references public.product_variant_options(id) on delete restrict,
  primary key (variant_id, group_id),
  unique (variant_id, option_id)
);
create index if not exists product_variant_option_values_option_idx on public.product_variant_option_values(option_id);

alter table public.order_items add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
alter table public.order_items add column if not exists variant_label text;
alter table public.order_items add column if not exists variant_options jsonb not null default '[]'::jsonb;
alter table public.inventory_movements add column if not exists variant_id uuid references public.product_variants(id) on delete set null;
alter table public.orders add column if not exists stock_reserved boolean not null default false;

alter table public.product_variant_groups enable row level security;
alter table public.product_variant_options enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_variant_option_values enable row level security;

drop policy if exists "Variant groups admin manage" on public.product_variant_groups;
create policy "Variant groups admin manage" on public.product_variant_groups for all to authenticated using (private.is_store_admin()) with check (private.is_store_admin());
drop policy if exists "Variant groups public read active products" on public.product_variant_groups;
create policy "Variant groups public read active products" on public.product_variant_groups for select to anon, authenticated using (exists(select 1 from public.products p where p.id=product_variant_groups.product_id and p.status='active') or private.is_store_admin());

drop policy if exists "Variant options admin manage" on public.product_variant_options;
create policy "Variant options admin manage" on public.product_variant_options for all to authenticated using (private.is_store_admin()) with check (private.is_store_admin());
drop policy if exists "Variant options public read active products" on public.product_variant_options;
create policy "Variant options public read active products" on public.product_variant_options for select to anon, authenticated using (
  exists(select 1 from public.product_variant_groups g join public.products p on p.id=g.product_id where g.id=product_variant_options.group_id and p.status='active')
  or private.is_store_admin()
);

drop policy if exists "Variants admin manage" on public.product_variants;
create policy "Variants admin manage" on public.product_variants for all to authenticated using (private.is_store_admin()) with check (private.is_store_admin());
drop policy if exists "Variants public read active products" on public.product_variants;
create policy "Variants public read active products" on public.product_variants for select to anon, authenticated using (
  (is_active and stock_quantity > 0 and exists(select 1 from public.products p where p.id=product_variants.product_id and p.status='active'))
  or private.is_store_admin()
);

drop policy if exists "Variant option values admin manage" on public.product_variant_option_values;
create policy "Variant option values admin manage" on public.product_variant_option_values for all to authenticated using (private.is_store_admin()) with check (private.is_store_admin());
drop policy if exists "Variant option values public read active products" on public.product_variant_option_values;
create policy "Variant option values public read active products" on public.product_variant_option_values for select to anon, authenticated using (
  exists(select 1 from public.product_variants v join public.products p on p.id=v.product_id where v.id=product_variant_option_values.variant_id and v.is_active and v.stock_quantity>0 and p.status='active')
  or private.is_store_admin()
);

grant select on public.product_variant_groups, public.product_variant_options, public.product_variants, public.product_variant_option_values to anon, authenticated;
grant insert, update, delete on public.product_variant_groups, public.product_variant_options, public.product_variants, public.product_variant_option_values to authenticated;

create or replace function public.sync_product_variant_stock(p_product_id uuid)
returns void
language sql
security invoker
set search_path = ''
as $$
  update public.products p
  set stock_quantity = coalesce((select sum(v.stock_quantity)::integer from public.product_variants v where v.product_id=p.id),0),
      updated_at = now()
  where p.id = p_product_id
    and exists(select 1 from public.product_variant_groups g where g.product_id=p.id);
$$;
revoke all on function public.sync_product_variant_stock(uuid) from public, anon, authenticated;

create or replace function public.apply_order_stock_reservation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_item record;
  v_stock integer;
begin
  if tg_op <> 'UPDATE' or old.status is not distinct from new.status then
    return new;
  end if;

  new.stock_reserved := new.status in ('confirmed','processing','shipped','delivered');

  if old.stock_reserved is not distinct from new.stock_reserved then
    return new;
  end if;

  for v_item in
    select oi.product_id, oi.variant_id, sum(oi.quantity)::integer as quantity
    from public.order_items oi
    where oi.order_id = new.id
    group by oi.product_id, oi.variant_id
  loop
    if v_item.variant_id is not null then
      select stock_quantity into v_stock
      from public.product_variants
      where id = v_item.variant_id
        and product_id = v_item.product_id
        and (not new.stock_reserved or is_active)
      for update;
      if not found then
        raise exception 'A selected product combination is no longer available';
      end if;
      if new.stock_reserved and v_stock < v_item.quantity then
        raise exception 'Insufficient stock for the selected combination';
      end if;
      update public.product_variants
      set stock_quantity = stock_quantity + case when new.stock_reserved then -v_item.quantity else v_item.quantity end,
          updated_at = now()
      where id = v_item.variant_id;
      perform public.sync_product_variant_stock(v_item.product_id);
    else
      select stock_quantity into v_stock from public.products where id=v_item.product_id for update;
      if not found then raise exception 'A product in this order no longer exists'; end if;
      if new.stock_reserved and v_stock < v_item.quantity then
        raise exception 'Insufficient stock for product';
      end if;
      update public.products
      set stock_quantity = stock_quantity + case when new.stock_reserved then -v_item.quantity else v_item.quantity end,
          updated_at = now()
      where id=v_item.product_id;
    end if;

    insert into public.inventory_movements(product_id,variant_id,movement_type,quantity_change,reason,reference_order_id)
    values(v_item.product_id,v_item.variant_id,
      case when new.stock_reserved then 'sale'::public.inventory_movement_type else 'return'::public.inventory_movement_type end,
      case when new.stock_reserved then -v_item.quantity else v_item.quantity end,
      case when new.stock_reserved then 'Order confirmed · stock reserved' else 'Order cancelled/returned · stock restored' end,
      new.id);
  end loop;
  return new;
end;
$$;

drop trigger if exists orders_apply_stock_reservation on public.orders;
create trigger orders_apply_stock_reservation
before update of status on public.orders
for each row execute function public.apply_order_stock_reservation();

create or replace function public.submit_cod_order(
  p_customer_name text,
  p_customer_phone text,
  p_shipping_city text,
  p_shipping_address text,
  p_items jsonb,
  p_customer_email text default null,
  p_customer_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_customer_id uuid;
  v_order_id uuid;
  v_order_number bigint;
  v_subtotal numeric(12,2) := 0;
  v_shipping_fee numeric(12,2) := 0;
  v_total numeric(12,2);
  v_item record;
  v_product public.products%rowtype;
  v_variant public.product_variants%rowtype;
  v_variant_options jsonb;
  v_variant_label text;
  v_price numeric(12,2);
  v_has_variants boolean;
begin
  if nullif(trim(p_customer_name),'') is null or nullif(trim(p_customer_phone),'') is null
     or nullif(trim(p_shipping_city),'') is null or nullif(trim(p_shipping_address),'') is null then
    raise exception 'Please provide all required customer and delivery details';
  end if;
  if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>30 then
    raise exception 'Order must contain between 1 and 30 item entries';
  end if;

  for v_item in
    select (x.value->>'product_id')::uuid as product_id,
           nullif(x.value->>'variant_id','')::uuid as variant_id,
           sum((x.value->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as x(value)
    group by (x.value->>'product_id')::uuid, nullif(x.value->>'variant_id','')::uuid
  loop
    if v_item.product_id is null or v_item.quantity is null or v_item.quantity<1 or v_item.quantity>50 then
      raise exception 'Invalid product or quantity';
    end if;
    select * into v_product from public.products where id=v_item.product_id and status='active' for update;
    if not found then raise exception 'A selected product is unavailable'; end if;
    select exists(select 1 from public.product_variant_groups g where g.product_id=v_product.id) into v_has_variants;

    if v_has_variants then
      if v_item.variant_id is null then raise exception 'Please select a product combination'; end if;
      select * into v_variant from public.product_variants
      where id=v_item.variant_id and product_id=v_product.id and is_active and stock_quantity>0
      for update;
      if not found then raise exception 'The selected product combination is unavailable'; end if;
      if v_variant.stock_quantity<v_item.quantity then raise exception 'Insufficient stock for the selected combination'; end if;
      v_price:=v_variant.price;
      select
        coalesce(jsonb_agg(jsonb_build_object('group',g.name,'value',o.value,'type',g.option_type,'color_hex',o.color_hex) order by g.sort_order),'[]'::jsonb),
        string_agg(g.name||': '||o.value,' · ' order by g.sort_order)
      into v_variant_options,v_variant_label
      from public.product_variant_option_values vv
      join public.product_variant_groups g on g.id=vv.group_id
      join public.product_variant_options o on o.id=vv.option_id
      where vv.variant_id=v_variant.id;
    else
      if v_item.variant_id is not null then raise exception 'Invalid product combination'; end if;
      if v_product.stock_quantity<v_item.quantity then raise exception 'Insufficient stock for product: %',v_product.name; end if;
      v_price:=v_product.price;
      v_variant_options:='[]'::jsonb;
      v_variant_label:=null;
    end if;
    v_subtotal:=v_subtotal+(v_price*v_item.quantity);
  end loop;

  select coalesce((select sr.fee from public.shipping_rates sr where lower(trim(sr.city))=lower(trim(p_shipping_city)) and sr.is_active limit 1),s.default_shipping_fee,0)
  into v_shipping_fee from public.store_settings s where s.id=1;
  v_total:=v_subtotal+v_shipping_fee;

  insert into public.customers(full_name,phone,email,city,address)
  values(trim(p_customer_name),trim(p_customer_phone),nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address))
  on conflict(phone) do update set full_name=excluded.full_name,email=coalesce(excluded.email,public.customers.email),
    city=excluded.city,address=excluded.address,updated_at=now()
  returning id into v_customer_id;

  insert into public.orders(customer_id,customer_name,customer_phone,customer_email,shipping_city,shipping_address,customer_note,status,payment_method,payment_status,subtotal,shipping_fee,total,source,stock_reserved)
  values(v_customer_id,trim(p_customer_name),trim(p_customer_phone),nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address),
    nullif(trim(p_customer_note),''),'pending','cash_on_delivery','unpaid',v_subtotal,v_shipping_fee,v_total,'website',false)
  returning id,order_number into v_order_id,v_order_number;

  for v_item in
    select (x.value->>'product_id')::uuid as product_id,
           nullif(x.value->>'variant_id','')::uuid as variant_id,
           sum((x.value->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as x(value)
    group by (x.value->>'product_id')::uuid, nullif(x.value->>'variant_id','')::uuid
  loop
    select * into v_product from public.products where id=v_item.product_id;
    if v_item.variant_id is not null then
      select * into v_variant from public.product_variants where id=v_item.variant_id and product_id=v_product.id;
      v_price:=v_variant.price;
      select
        coalesce(jsonb_agg(jsonb_build_object('group',g.name,'value',o.value,'type',g.option_type,'color_hex',o.color_hex) order by g.sort_order),'[]'::jsonb),
        string_agg(g.name||': '||o.value,' · ' order by g.sort_order)
      into v_variant_options,v_variant_label
      from public.product_variant_option_values vv
      join public.product_variant_groups g on g.id=vv.group_id
      join public.product_variant_options o on o.id=vv.option_id
      where vv.variant_id=v_variant.id;
    else
      v_price:=v_product.price; v_variant_options:='[]'::jsonb; v_variant_label:=null;
    end if;
    insert into public.order_items(order_id,product_id,product_name,sku,unit_price,quantity,line_total,variant_id,variant_label,variant_options)
    values(v_order_id,v_product.id,v_product.name,coalesce(v_variant.sku,v_product.sku),v_price,v_item.quantity,v_price*v_item.quantity,
      v_item.variant_id,v_variant_label,v_variant_options);
    v_variant:=null;
  end loop;

  return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'subtotal',v_subtotal,
    'shipping_fee',v_shipping_fee,'total',v_total,'currency','MAD');
end;
$function$;

revoke all on function public.submit_cod_order(text,text,text,text,jsonb,text,text) from public;
grant execute on function public.submit_cod_order(text,text,text,text,jsonb,text,text) to anon, authenticated;
