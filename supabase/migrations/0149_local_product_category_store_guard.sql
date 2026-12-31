begin;

create or replace function public.enforce_product_vendor_category()
returns trigger
language plpgsql
security definer
set search_path=public,pg_temp
as $$
begin
  if new.catalog_scope='global' then
    if new.vendor_id is not null or new.vendor_product_category_id is not null then
      raise exception 'Global products cannot belong to a store or an internal store category'
        using errcode='23514';
    end if;
    if new.category_id is null or not exists (
      select 1 from public.categories c where c.id=new.category_id and c.is_active
    ) then
      raise exception 'A global product must use an active platform category'
        using errcode='23514';
    end if;
    return new;
  end if;

  if new.vendor_id is null then
    if new.local_store_id is null or new.category_id is null or new.vendor_product_category_id is not null
      or not exists (
        select 1
        from public.local_category_stores s
        join public.categories c on c.id=s.category_id
        where s.id=new.local_store_id and s.category_id=new.category_id and c.is_active
      )
    then
      raise exception 'A central local product must use its active category store'
        using errcode='23514';
    end if;
    return new;
  end if;

  if tg_op='UPDATE' and old.category_id is null and old.vendor_product_category_id is null
    and new.category_id is null and new.vendor_product_category_id is null and new.vendor_id=old.vendor_id then
    return new;
  end if;
  if new.vendor_product_category_id is not null and not exists (
    select 1 from public.vendor_product_categories c
    where c.id=new.vendor_product_category_id and c.vendor_id=new.vendor_id and c.is_active
  ) then
    raise exception 'The internal category must belong to the selected store'
      using errcode='23514';
  end if;
  if new.category_id is not null then
    if not exists (
      select 1
      from public.vendor_categories vc
      join public.categories c on c.id=vc.category_id
      where vc.vendor_id=new.vendor_id and vc.category_id=new.category_id and c.is_active
    ) then
      raise exception 'The platform category must belong to the selected store'
        using errcode='23514';
    end if;
  elsif new.vendor_product_category_id is null then
    raise exception 'A product must belong to a store category'
      using errcode='23514';
  end if;
  return new;
end;
$$;

commit;
