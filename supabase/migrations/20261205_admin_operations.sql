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

-- Seed the editable storefront section controls (configuration only; no demo products).
insert into public.storefront_sections(section_key,title,subtitle,is_enabled,sort_order) values
 ('hero','Produit à la une','Sélection principale',true,1),
 ('best_sellers','Best sellers','Les favoris de nos clients',true,2),
 ('campaign','Campagne','Le bon choix, au bon moment',true,3),
 ('new_arrivals','New arrivals','Fraîchement arrivés',true,4),
 ('offers','Promotions','Les offres HIGHEND',true,5),
 ('categories','Catégories','Parcourir la boutique',true,6),
 ('shipping','Livraison','Jusqu’à votre porte',true,7),
 ('packs','Packs','Plus malin ensemble',true,8),
 ('faq','FAQ','Questions fréquentes',true,9)
on conflict(section_key) do nothing;

-- City-specific delivery rate overrides, falling back to store_settings.default_shipping_fee.
create or replace function public.submit_cod_order(
 p_customer_name text,p_customer_phone text,p_shipping_city text,p_shipping_address text,
 p_items jsonb,p_customer_email text default null,p_customer_note text default null
) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
 v_customer_id uuid; v_order_id uuid; v_order_number bigint;
 v_subtotal numeric(12,2):=0; v_shipping_fee numeric(12,2):=0; v_total numeric(12,2);
 v_item record; v_product public.products%rowtype;
begin
 if nullif(trim(p_customer_name),'') is null or nullif(trim(p_customer_phone),'') is null
 or nullif(trim(p_shipping_city),'') is null or nullif(trim(p_shipping_address),'') is null then
  raise exception 'Please provide all required customer and delivery details';
 end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>30 then
  raise exception 'Order must contain between 1 and 30 item entries';
 end if;
 for v_item in
  select (x.value->>'product_id')::uuid as product_id,sum((x.value->>'quantity')::integer)::integer as quantity
  from jsonb_array_elements(p_items) as x(value) group by (x.value->>'product_id')::uuid
 loop
  if v_item.product_id is null or v_item.quantity is null or v_item.quantity<1 or v_item.quantity>50 then raise exception 'Invalid product or quantity'; end if;
  select * into v_product from public.products where id=v_item.product_id and status='active' for update;
  if not found then raise exception 'A selected product is unavailable'; end if;
  if v_product.stock_quantity<v_item.quantity then raise exception 'Insufficient stock for product: %',v_product.name; end if;
  v_subtotal:=v_subtotal+(v_product.price*v_item.quantity);
 end loop;
 select coalesce((select sr.fee from public.shipping_rates sr where lower(trim(sr.city))=lower(trim(p_shipping_city)) and sr.is_active limit 1),s.default_shipping_fee,0)
 into v_shipping_fee from public.store_settings s where s.id=1;
 v_total:=v_subtotal+v_shipping_fee;
 insert into public.customers(full_name,phone,email,city,address)
 values(trim(p_customer_name),trim(p_customer_phone),nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address))
 returning id into v_customer_id;
 insert into public.orders(customer_id,customer_name,customer_phone,customer_email,shipping_city,shipping_address,customer_note,status,payment_method,payment_status,subtotal,shipping_fee,total,source)
 values(v_customer_id,trim(p_customer_name),trim(p_customer_phone),nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address),nullif(trim(p_customer_note),''),'pending','cash_on_delivery','unpaid',v_subtotal,v_shipping_fee,v_total,'website')
 returning id,order_number into v_order_id,v_order_number;
 for v_item in
  select (x.value->>'product_id')::uuid as product_id,sum((x.value->>'quantity')::integer)::integer as quantity
  from jsonb_array_elements(p_items) as x(value) group by (x.value->>'product_id')::uuid
 loop
  select * into v_product from public.products where id=v_item.product_id;
  insert into public.order_items(order_id,product_id,product_name,sku,unit_price,quantity,line_total)
  values(v_order_id,v_product.id,v_product.name,v_product.sku,v_product.price,v_item.quantity,v_product.price*v_item.quantity);
  update public.products set stock_quantity=stock_quantity-v_item.quantity where id=v_product.id;
  insert into public.inventory_movements(product_id,movement_type,quantity_change,reason,reference_order_id)
  values(v_product.id,'sale',-v_item.quantity,'Website COD order',v_order_id);
 end loop;
 return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,'currency','MAD');
end;
$function$;

-- Atomic stock adjustments restricted to authenticated store administrators.
create or replace function public.admin_adjust_inventory(
 p_product_id uuid,p_quantity_change integer,p_movement_type public.inventory_movement_type,p_reason text default null
) returns integer language plpgsql security invoker set search_path = '' as $function$
declare v_new_quantity integer;
begin
 if not private.is_store_admin() then raise exception 'Administrator access required'; end if;
 if p_quantity_change=0 then raise exception 'Quantity change cannot be zero'; end if;
 if p_movement_type='sale' then raise exception 'Sales movements are created by checkout'; end if;
 if p_movement_type in ('restock','return') and p_quantity_change<0 then raise exception 'This movement must increase stock'; end if;
 update public.products set stock_quantity=stock_quantity+p_quantity_change where id=p_product_id returning stock_quantity into v_new_quantity;
 if not found then raise exception 'Product not found'; end if;
 if v_new_quantity<0 then raise exception 'Stock cannot become negative'; end if;
 insert into public.inventory_movements(product_id,movement_type,quantity_change,reason,created_by)
 values(p_product_id,p_movement_type,p_quantity_change,nullif(trim(p_reason),''),(select auth.uid()));
 return v_new_quantity;
end;
$function$;
revoke all on function public.admin_adjust_inventory(uuid,integer,public.inventory_movement_type,text) from public,anon;
grant execute on function public.admin_adjust_inventory(uuid,integer,public.inventory_movement_type,text) to authenticated;

-- Enable the private admin's live order notification stream.
do $publication$
begin
 if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='orders') then
  alter publication supabase_realtime add table public.orders;
 end if;
end;
$publication$;

-- Reuse a customer record by phone so the customer timeline aggregates repeat orders.
create unique index if not exists customers_phone_unique_idx on public.customers(phone);
create or replace function public.submit_cod_order(
 p_customer_name text,p_customer_phone text,p_shipping_city text,p_shipping_address text,
 p_items jsonb,p_customer_email text default null,p_customer_note text default null
) returns jsonb language plpgsql security definer set search_path to '' as $function$
declare
 v_customer_id uuid; v_order_id uuid; v_order_number bigint;
 v_subtotal numeric(12,2):=0; v_shipping_fee numeric(12,2):=0; v_total numeric(12,2);
 v_item record; v_product public.products%rowtype;
begin
 if nullif(trim(p_customer_name),'') is null or nullif(trim(p_customer_phone),'') is null
 or nullif(trim(p_shipping_city),'') is null or nullif(trim(p_shipping_address),'') is null then
  raise exception 'Please provide all required customer and delivery details';
 end if;
 if p_items is null or jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)=0 or jsonb_array_length(p_items)>30 then
  raise exception 'Order must contain between 1 and 30 item entries';
 end if;
 for v_item in select (x.value->>'product_id')::uuid as product_id,sum((x.value->>'quantity')::integer)::integer as quantity from jsonb_array_elements(p_items) as x(value) group by (x.value->>'product_id')::uuid loop
  if v_item.product_id is null or v_item.quantity is null or v_item.quantity<1 or v_item.quantity>50 then raise exception 'Invalid product or quantity'; end if;
  select * into v_product from public.products where id=v_item.product_id and status='active' for update;
  if not found then raise exception 'A selected product is unavailable'; end if;
  if v_product.stock_quantity<v_item.quantity then raise exception 'Insufficient stock for product: %',v_product.name; end if;
  v_subtotal:=v_subtotal+(v_product.price*v_item.quantity);
 end loop;
 select coalesce((select sr.fee from public.shipping_rates sr where lower(trim(sr.city))=lower(trim(p_shipping_city)) and sr.is_active limit 1),s.default_shipping_fee,0) into v_shipping_fee from public.store_settings s where s.id=1;
 v_total:=v_subtotal+v_shipping_fee;
 insert into public.customers(full_name,phone,email,city,address)
 values(trim(p_customer_name),trim(p_customer_phone),nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address))
 on conflict(phone) do update set full_name=excluded.full_name,email=coalesce(excluded.email,public.customers.email),city=excluded.city,address=excluded.address,updated_at=now()
 returning id into v_customer_id;
 insert into public.orders(customer_id,customer_name,customer_phone,customer_email,shipping_city,shipping_address,customer_note,status,payment_method,payment_status,subtotal,shipping_fee,total,source)
 values(v_customer_id,trim(p_customer_name),trim(p_customer_phone),nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address),nullif(trim(p_customer_note),''),'pending','cash_on_delivery','unpaid',v_subtotal,v_shipping_fee,v_total,'website')
 returning id,order_number into v_order_id,v_order_number;
 for v_item in select (x.value->>'product_id')::uuid as product_id,sum((x.value->>'quantity')::integer)::integer as quantity from jsonb_array_elements(p_items) as x(value) group by (x.value->>'product_id')::uuid loop
  select * into v_product from public.products where id=v_item.product_id;
  insert into public.order_items(order_id,product_id,product_name,sku,unit_price,quantity,line_total) values(v_order_id,v_product.id,v_product.name,v_product.sku,v_product.price,v_item.quantity,v_product.price*v_item.quantity);
  update public.products set stock_quantity=stock_quantity-v_item.quantity where id=v_product.id;
  insert into public.inventory_movements(product_id,movement_type,quantity_change,reason,reference_order_id) values(v_product.id,'sale',-v_item.quantity,'Website COD order',v_order_id);
 end loop;
 return jsonb_build_object('order_id',v_order_id,'order_number',v_order_number,'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,'total',v_total,'currency','MAD');
end;
$function$;
