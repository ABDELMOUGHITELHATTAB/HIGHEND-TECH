create or replace function public.sync_product_variant_stock(p_product_id uuid)
returns void language sql security invoker set search_path = '' as $$
  update public.products p
  set stock_quantity=coalesce((select sum(v.stock_quantity)::integer from public.product_variants v where v.product_id=p.id and v.is_active),0),
      updated_at=now()
  where p.id=p_product_id and exists(select 1 from public.product_variant_groups g where g.product_id=p.id and g.is_active);
$$;
revoke all on function public.sync_product_variant_stock(uuid) from public,anon,authenticated;

create or replace function public.apply_order_stock_reservation()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_item record; v_stock integer;
begin
  if tg_op<>'UPDATE' or old.status is not distinct from new.status then return new; end if;
  new.stock_reserved:=new.status in ('confirmed','processing','shipped','delivered');
  if old.stock_reserved is not distinct from new.stock_reserved then return new; end if;
  for v_item in
    select oi.product_id,oi.variant_id,sum(oi.quantity)::integer quantity
    from public.order_items oi where oi.order_id=new.id group by oi.product_id,oi.variant_id
  loop
    if v_item.variant_id is not null then
      select stock_quantity into v_stock from public.product_variants
      where id=v_item.variant_id and product_id=v_item.product_id and (not new.stock_reserved or is_active) for update;
      if not found then raise exception 'A selected product combination is no longer available'; end if;
      if new.stock_reserved and v_stock<v_item.quantity then raise exception 'Insufficient stock for the selected combination'; end if;
      update public.product_variants set stock_quantity=stock_quantity+case when new.stock_reserved then -v_item.quantity else v_item.quantity end,updated_at=now()
      where id=v_item.variant_id;
      perform public.sync_product_variant_stock(v_item.product_id);
      -- Variant inventory is intentionally represented by its current quantity only; no movement history is created.
    else
      select stock_quantity into v_stock from public.products where id=v_item.product_id for update;
      if not found then raise exception 'A product in this order no longer exists'; end if;
      if new.stock_reserved and v_stock<v_item.quantity then raise exception 'Insufficient stock for product'; end if;
      update public.products set stock_quantity=stock_quantity+case when new.stock_reserved then -v_item.quantity else v_item.quantity end,updated_at=now()
      where id=v_item.product_id;
      insert into public.inventory_movements(product_id,variant_id,movement_type,quantity_change,reason,reference_order_id)
      values(v_item.product_id,null,
        case when new.stock_reserved then 'sale'::public.inventory_movement_type else 'return'::public.inventory_movement_type end,
        case when new.stock_reserved then -v_item.quantity else v_item.quantity end,
        case when new.stock_reserved then 'Order confirmed · stock reserved' else 'Order cancelled/returned · stock restored' end,new.id);
    end if;
  end loop;
  return new;
end;
$$;
revoke all on function public.apply_order_stock_reservation() from public,anon,authenticated;