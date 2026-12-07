-- HIGHEND TECH — serialize category display-limit checks and ignore inactive categories
create or replace function public.enforce_category_display_limits()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  nav_count integer;
  featured_count integer;
begin
  -- Serialize display-flag writes so concurrent admin sessions cannot exceed either limit.
  perform pg_advisory_xact_lock(772202612);

  if new.is_active and new.is_nav_visible then
    select count(*) into nav_count
    from public.categories c
    where c.is_active and c.is_nav_visible
      and (tg_op = 'INSERT' or c.id <> new.id);
    if nav_count >= 7 then
      raise exception 'Vous pouvez afficher au maximum 7 catégories dans la barre de navigation.';
    end if;
  end if;

  if new.is_active and new.is_featured then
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
