-- HIGHEND TECH — category management and media
alter table public.categories
  add column if not exists icon_name text not null default 'category',
  add column if not exists is_nav_visible boolean not null default false,
  add column if not exists nav_sort_order integer not null default 0,
  add column if not exists is_featured boolean not null default false,
  add column if not exists featured_sort_order integer not null default 0;

create index if not exists categories_nav_order_idx
  on public.categories (nav_sort_order, sort_order)
  where is_active and is_nav_visible;

create index if not exists categories_featured_order_idx
  on public.categories (featured_sort_order, sort_order)
  where is_active and is_featured;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('category-images', 'category-images', true, 5242880, array['image/jpeg','image/png','image/webp','image/avif'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Category images admin insert" on storage.objects;
create policy "Category images admin insert"
on storage.objects for insert to authenticated
with check (bucket_id = 'category-images' and private.is_store_admin());

drop policy if exists "Category images admin update" on storage.objects;
create policy "Category images admin update"
on storage.objects for update to authenticated
using (bucket_id = 'category-images' and private.is_store_admin())
with check (bucket_id = 'category-images' and private.is_store_admin());

drop policy if exists "Category images admin delete" on storage.objects;
create policy "Category images admin delete"
on storage.objects for delete to authenticated
using (bucket_id = 'category-images' and private.is_store_admin());

create or replace function public.enforce_category_display_limits()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  nav_count integer;
  featured_count integer;
begin
  if new.is_nav_visible then
    select count(*) into nav_count
    from public.categories c
    where c.is_active and c.is_nav_visible
      and (tg_op = 'INSERT' or c.id <> new.id);
    if nav_count >= 7 then
      raise exception 'Vous pouvez afficher au maximum 7 catégories dans la barre de navigation.';
    end if;
  end if;

  if new.is_featured then
    select count(*) into featured_count
    from public.categories c
    where c.is_active and c.is_featured
      and (tg_op = 'INSERT' or c.id <> new.id);
    if featured_count >= 4 then
      raise exception 'Vous pouvez mettre au maximum 4 catégories en avant sur la page d’accueil.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists categories_display_limits on public.categories;
create trigger categories_display_limits
before insert or update of is_nav_visible, is_featured, is_active
on public.categories
for each row execute function public.enforce_category_display_limits();
