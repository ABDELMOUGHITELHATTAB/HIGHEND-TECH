-- HIGHEND TECH: atomic order status transitions, stock restoration, free shipping and coupons.
-- Apply this migration in Supabase SQL Editor after reviewing the schema assumptions below.
alter table public.orders
  add column if not exists discount_amount numeric(12,2) not null default 0,
  add column if not exists coupon_code text;

-- Public storefronts may read only active offers within their validity dates.
-- Admin users retain full CRUD access through the existing store-admin helper.
alter table public.offers enable row level security;
revoke all on table public.offers from anon;
grant select on table public.offers to anon;
grant select, insert, update, delete on table public.offers to authenticated;
drop policy if exists "Public active offers read" on public.offers;
create policy "Public active offers read"
  on public.offers for select to anon
  using (
    is_active = true
    and (starts_at is null or starts_at::date <= current_date)
    and (ends_at is null or ends_at::date >= current_date)
  );
drop policy if exists "Offers admin all" on public.offers;
create policy "Offers admin all"
  on public.offers for all to authenticated
  using (private.is_store_admin())
  with check (private.is_store_admin());

-- Replace the public checkout RPC with a version that calculates every amount server-side.
drop function if exists public.submit_cod_order(text,text,text,text,jsonb,text,text);
create function public.submit_cod_order(
  p_customer_name text,
  p_customer_phone text,
  p_shipping_city text,
  p_shipping_address text,
  p_items jsonb,
  p_customer_email text default null,
  p_customer_note text default null,
  p_coupon_code text default null
) returns jsonb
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
  v_default_shipping_fee numeric(12,2) := 0;
  v_free_shipping_threshold numeric(12,2);
  v_discount_amount numeric(12,2) := 0;
  v_total numeric(12,2);
  v_coupon_code text := nullif(upper(trim(coalesce(p_coupon_code,''))),'');
  v_offer public.offers%rowtype;
  v_item record;
  v_product public.products%rowtype;
begin
  if nullif(trim(p_customer_name),'') is null
     or nullif(trim(p_customer_phone),'') is null
     or nullif(trim(p_shipping_city),'') is null
     or nullif(trim(p_shipping_address),'') is null then
    raise exception 'Please provide all required customer and delivery details';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 30 then
    raise exception 'Order must contain between 1 and 30 item entries';
  end if;

  -- Lock products while checking and calculating the subtotal to prevent overselling.
  for v_item in
    select (x.value->>'product_id')::uuid as product_id,
           sum((x.value->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as x(value)
    group by (x.value->>'product_id')::uuid
    order by product_id
  loop
    if v_item.product_id is null or v_item.quantity is null
       or v_item.quantity < 1 or v_item.quantity > 50 then
      raise exception 'Invalid product or quantity';
    end if;
    select * into v_product
    from public.products
    where id = v_item.product_id and status = 'active'
    for update;
    if not found then raise exception 'A selected product is unavailable'; end if;
    if v_product.stock_quantity < v_item.quantity then
      raise exception 'Insufficient stock for product: %', v_product.name;
    end if;
    v_subtotal := v_subtotal + (v_product.price * v_item.quantity);
  end loop;

  select coalesce(s.default_shipping_fee,0), s.free_shipping_threshold
    into v_default_shipping_fee, v_free_shipping_threshold
  from public.store_settings s
  where s.id = 1;

  select coalesce((
    select sr.fee
    from public.shipping_rates sr
    where lower(trim(sr.city)) = lower(trim(p_shipping_city))
      and sr.is_active
    limit 1
  ), v_default_shipping_fee, 0)
  into v_shipping_fee;

  if v_free_shipping_threshold is not null
     and v_free_shipping_threshold > 0
     and v_subtotal >= v_free_shipping_threshold then
    v_shipping_fee := 0;
  end if;

  if v_coupon_code is not null then
    select o.* into v_offer
    from public.offers o
    where o.is_active = true
      and upper(trim(coalesce(o.coupon_code,''))) = v_coupon_code
      and (o.starts_at is null or o.starts_at::date <= current_date)
      and (o.ends_at is null or o.ends_at::date >= current_date)
    order by o.created_at desc
    limit 1;

    if not found then raise exception 'Code promo invalide ou expiré'; end if;
    if v_offer.discount_value is null or v_offer.discount_value <= 0 then
      raise exception 'Code promo invalide';
    end if;

    if v_offer.discount_type = 'percentage' then
      if v_offer.discount_value > 100 then
        raise exception 'Le pourcentage de réduction ne peut pas dépasser 100';
      end if;
      v_discount_amount := round(v_subtotal * v_offer.discount_value / 100, 2);
    elsif v_offer.discount_type = 'fixed_amount' then
      v_discount_amount := least(v_subtotal, v_offer.discount_value);
    else
      raise exception 'Type de réduction non pris en charge';
    end if;
  end if;

  v_total := greatest(0, v_subtotal - v_discount_amount + v_shipping_fee);

  insert into public.customers(full_name,phone,email,city,address)
  values(trim(p_customer_name),trim(p_customer_phone),
         nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address))
  on conflict(phone) do update
    set full_name = excluded.full_name,
        email = coalesce(excluded.email,public.customers.email),
        city = excluded.city,
        address = excluded.address,
        updated_at = now()
  returning id into v_customer_id;

  insert into public.orders(
    customer_id,customer_name,customer_phone,customer_email,shipping_city,
    shipping_address,customer_note,status,payment_method,payment_status,
    subtotal,shipping_fee,discount_amount,coupon_code,total,source
  )
  values(
    v_customer_id,trim(p_customer_name),trim(p_customer_phone),
    nullif(trim(p_customer_email),''),trim(p_shipping_city),trim(p_shipping_address),
    nullif(trim(p_customer_note),''),'pending','cash_on_delivery','unpaid',
    v_subtotal,v_shipping_fee,v_discount_amount,v_coupon_code,v_total,'website'
  )
  returning id,order_number into v_order_id,v_order_number;

  for v_item in
    select (x.value->>'product_id')::uuid as product_id,
           sum((x.value->>'quantity')::integer)::integer as quantity
    from jsonb_array_elements(p_items) as x(value)
    group by (x.value->>'product_id')::uuid
  loop
    select * into v_product from public.products where id = v_item.product_id;
    insert into public.order_items(order_id,product_id,product_name,sku,unit_price,quantity,line_total)
    values(v_order_id,v_product.id,v_product.name,v_product.sku,v_product.price,
           v_item.quantity,v_product.price*v_item.quantity);
    update public.products
      set stock_quantity = stock_quantity - v_item.quantity
      where id = v_product.id;
    insert into public.inventory_movements(
      product_id,movement_type,quantity_change,reason,reference_order_id
    ) values(v_product.id,'sale',-v_item.quantity,'Website COD order',v_order_id);
  end loop;

  return jsonb_build_object(
    'order_id',v_order_id,'order_number',v_order_number,
    'subtotal',v_subtotal,'shipping_fee',v_shipping_fee,
    'discount_amount',v_discount_amount,'coupon_code',v_coupon_code,
    'total',v_total,'currency','MAD'
  );
end;
$function$;

revoke all on function public.submit_cod_order(text,text,text,text,jsonb,text,text,text) from public;
grant execute on function public.submit_cod_order(text,text,text,text,jsonb,text,text,text) to anon, authenticated;

-- Admin-only and idempotent order status changes. Stock is restored once on cancel/return.
create or replace function public.admin_update_order_status(
  p_order_id uuid,
  p_new_status text
) returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_item record;
  v_restored integer := 0;
  v_status_type text;
begin
  if not private.is_store_admin() then
    raise exception 'Administrator access required';
  end if;

  if p_new_status is null or p_new_status not in ('pending','confirmed','processing','shipped','delivered','cancelled','returned') then
    raise exception 'Statut de commande invalide';
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id
  for update;

  if not found then raise exception 'Commande introuvable'; end if;
  if v_order.status::text = p_new_status then
    return jsonb_build_object('order_id',p_order_id,'status',p_new_status,'stock_restored',0,'unchanged',true);
  end if;
  if v_order.status::text in ('cancelled','returned') then
    raise exception 'Une commande annulée ou retournée ne peut pas être réactivée directement';
  end if;
  if p_new_status = 'returned' and v_order.status::text <> 'delivered' then
    raise exception 'Seule une commande livrée peut être marquée comme retournée';
  end if;
  if p_new_status = 'cancelled' and v_order.status::text = 'delivered' then
    raise exception 'Une commande livrée doit être marquée comme retournée, pas annulée';
  end if;

  if p_new_status in ('cancelled','returned') then
    for v_item in
      select oi.product_id, sum(oi.quantity)::integer as quantity
      from public.order_items oi
      where oi.order_id = p_order_id and oi.product_id is not null
      group by oi.product_id
      order by oi.product_id
    loop
      -- The order row is locked above, so repeated/concurrent status updates cannot double-restock.
      if not exists (
        select 1
        from public.inventory_movements im
        where im.reference_order_id = p_order_id
          and im.product_id = v_item.product_id
          and im.movement_type = 'return'
      ) then
        update public.products
          set stock_quantity = stock_quantity + v_item.quantity
          where id = v_item.product_id;
        if found then
          insert into public.inventory_movements(
            product_id,movement_type,quantity_change,reason,reference_order_id,created_by
          ) values(
            v_item.product_id,'return',v_item.quantity,
            case when p_new_status = 'cancelled' then 'Stock restored: order cancelled' else 'Stock restored: order returned' end,
            p_order_id,auth.uid()
          );
          v_restored := v_restored + v_item.quantity;
        end if;
      end if;
    end loop;
  end if;

  -- Cast to the actual status column type (text or enum) without assuming its name.
  select pg_catalog.format_type(a.atttypid,a.atttypmod)
    into v_status_type
  from pg_catalog.pg_attribute a
  where a.attrelid = 'public.orders'::regclass
    and a.attname = 'status'
    and a.attnum > 0
    and not a.attisdropped;
  if v_status_type is null then raise exception 'Order status column was not found'; end if;
  execute pg_catalog.format('update public.orders set status = $1::%s where id = $2',v_status_type)
    using p_new_status,p_order_id;
  return jsonb_build_object('order_id',p_order_id,'status',p_new_status,'stock_restored',v_restored,'unchanged',false);
end;
$function$;

revoke all on function public.admin_update_order_status(uuid,text) from public, anon;
grant execute on function public.admin_update_order_status(uuid,text) to authenticated;
