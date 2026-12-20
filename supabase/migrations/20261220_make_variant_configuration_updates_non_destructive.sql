alter table public.product_variant_groups add column if not exists is_active boolean not null default true;
alter table public.product_variant_options add column if not exists is_active boolean not null default true;

drop policy if exists "Variant options public read active products" on public.product_variant_options;
create policy "Variant options public read active products" on public.product_variant_options
for select to anon, authenticated using (
  is_active and exists(
    select 1 from public.product_variant_groups g join public.products p on p.id=g.product_id
    where g.id=product_variant_options.group_id and g.is_active and p.status='active'
  ) or private.is_store_admin()
);

create or replace function public.save_product_variant_configuration(p_product_id uuid, p_configuration jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_group jsonb; v_option jsonb; v_variant jsonb;
  v_group_id uuid; v_option_id uuid; v_variant_id uuid;
  v_group_name text; v_option_value text;
  v_variant_count integer := 0; v_group_count integer := 0;
  v_options jsonb; v_pairs jsonb;
begin
  if not private.is_store_admin() then raise exception 'Administrator access required'; end if;
  if not exists(select 1 from public.products where id=p_product_id) then raise exception 'Product not found'; end if;
  if p_configuration is null or jsonb_typeof(p_configuration)<>'object'
     or jsonb_typeof(coalesce(p_configuration->'groups','[]'::jsonb))<>'array'
     or jsonb_typeof(coalesce(p_configuration->'variants','[]'::jsonb))<>'array' then
    raise exception 'Invalid variant configuration';
  end if;
  if jsonb_array_length(coalesce(p_configuration->'groups','[]'::jsonb))=0 then
    if exists(select 1 from public.product_variant_groups where product_id=p_product_id and is_active) then
      raise exception 'Au moins un groupe doit rester tant que les combinaisons existent';
    end if;
    return jsonb_build_object('groups',0,'variants',0);
  end if;
  if jsonb_array_length(p_configuration->'groups')>20 or jsonb_array_length(p_configuration->'variants')>5000 then
    raise exception 'Configuration exceeds safe limit (20 groups / 5000 combinations)';
  end if;

  update public.product_variant_groups set is_active=false,updated_at=now() where product_id=p_product_id;
  update public.product_variant_options o set is_active=false
  from public.product_variant_groups g where o.group_id=g.id and g.product_id=p_product_id;

  for v_group in select value from jsonb_array_elements(p_configuration->'groups') loop
    v_group_name:=nullif(btrim(v_group->>'name'),'');
    if v_group_name is null then raise exception 'Every variant group needs a name'; end if;
    insert into public.product_variant_groups(product_id,name,option_type,sort_order,is_active,updated_at)
    values(p_product_id,v_group_name,coalesce(nullif(v_group->>'type',''),'buttons'),coalesce((v_group->>'sort_order')::integer,0),true,now())
    on conflict(product_id,name) do update set option_type=excluded.option_type,sort_order=excluded.sort_order,is_active=true,updated_at=now()
    returning id into v_group_id;
    v_group_count:=v_group_count+1;
    v_options:=coalesce(v_group->'options','[]'::jsonb);
    if jsonb_typeof(v_options)<>'array' or jsonb_array_length(v_options)=0 then raise exception 'Variant group "%" needs at least one option',v_group_name; end if;
    for v_option in select value from jsonb_array_elements(v_options) loop
      v_option_value:=nullif(btrim(v_option->>'value'),'');
      if v_option_value is null then raise exception 'Variant option cannot be empty'; end if;
      insert into public.product_variant_options(group_id,value,color_hex,image_url,sort_order,is_active)
      values(v_group_id,v_option_value,nullif(v_option->>'color_hex',''),nullif(v_option->>'image_url',''),coalesce((v_option->>'sort_order')::integer,0),true)
      on conflict(group_id,value) do update set color_hex=excluded.color_hex,image_url=excluded.image_url,sort_order=excluded.sort_order,is_active=true
      returning id into v_option_id;
    end loop;
  end loop;

  update public.product_variants set is_active=false,updated_at=now() where product_id=p_product_id;
  for v_variant in select value from jsonb_array_elements(p_configuration->'variants') loop
    if nullif(v_variant->>'selection_key','') is null then raise exception 'Every combination needs a stable selection key'; end if;
    insert into public.product_variants(product_id,sku,price,compare_at_price,price_adjustment,stock_quantity,is_active,sort_order,image_url,selection_key,updated_at)
    values(p_product_id,nullif(btrim(v_variant->>'sku'),''),(v_variant->>'price')::numeric,
      nullif(v_variant->>'compare_at_price','')::numeric,coalesce((v_variant->>'price_adjustment')::numeric,0),
      greatest(0,coalesce((v_variant->>'stock_quantity')::integer,0)),coalesce((v_variant->>'is_active')::boolean,true),
      coalesce((v_variant->>'sort_order')::integer,0),nullif(v_variant->>'image_url',''),v_variant->>'selection_key',now())
    on conflict(product_id,selection_key) do update set sku=excluded.sku,price=excluded.price,compare_at_price=excluded.compare_at_price,
      price_adjustment=excluded.price_adjustment,stock_quantity=excluded.stock_quantity,is_active=excluded.is_active,
      sort_order=excluded.sort_order,image_url=excluded.image_url,updated_at=now()
    returning id into v_variant_id;

    delete from public.product_variant_option_values where variant_id=v_variant_id;
    v_pairs:=coalesce(v_variant->'options','[]'::jsonb);
    if jsonb_typeof(v_pairs)<>'array' or jsonb_array_length(v_pairs)<>v_group_count then
      raise exception 'Every combination must contain one value from each group';
    end if;
    for v_option in select value from jsonb_array_elements(v_pairs) loop
      select g.id,o.id into v_group_id,v_option_id from public.product_variant_groups g
      join public.product_variant_options o on o.group_id=g.id
      where g.product_id=p_product_id and g.is_active and g.name=v_option->>'group'
        and o.is_active and o.value=v_option->>'value';
      if v_group_id is null or v_option_id is null then raise exception 'Combination references an unknown option'; end if;
      insert into public.product_variant_option_values(variant_id,group_id,option_id) values(v_variant_id,v_group_id,v_option_id);
    end loop;
    v_variant_count:=v_variant_count+1;
  end loop;
  if v_variant_count=0 then raise exception 'Generate at least one combination before saving'; end if;
  update public.products p set stock_quantity=coalesce((select sum(v.stock_quantity)::integer from public.product_variants v where v.product_id=p.id and v.is_active),0),updated_at=now()
  where p.id=p_product_id;
  return jsonb_build_object('groups',v_group_count,'variants',v_variant_count);
end;
$$;
revoke all on function public.save_product_variant_configuration(uuid,jsonb) from public,anon;
grant execute on function public.save_product_variant_configuration(uuid,jsonb) to authenticated;