CREATE OR REPLACE FUNCTION public.enforce_product_vendor_category()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
begin
  if new.catalog_scope='global' then
    if new.vendor_id is not null or new.local_store_id is not null or new.vendor_product_category_id is not null
      or new.category_id is null or not exists(select 1 from public.categories category
        where category.id=new.category_id and category.is_active) then
      raise exception 'A global product must use an active platform category and no local owner' using errcode='23514';
    end if;
    return new;
  end if;
  if new.vendor_id is null then
    if new.local_store_id is null or new.vendor_product_category_id is not null
      or not exists(select 1 from public.local_category_stores store
        where store.id=new.local_store_id and store.store_slug='local-products' and store.status='active'
          and store.category_id is null)
      or new.category_id is null or not exists(select 1 from public.categories category
        where category.id=new.category_id and category.is_active) then
      raise exception 'A central local product must use the active local store and an active section' using errcode='23514';
    end if;
    return new;
  end if;
  if tg_op='UPDATE' and old.category_id is null and old.vendor_product_category_id is null
    and new.category_id is null and new.vendor_product_category_id is null and new.vendor_id=old.vendor_id then
    return new;
  end if;
  if new.local_store_id is not null then
    raise exception 'Merchant products cannot use the central local store' using errcode='23514';
  end if;
  if new.vendor_product_category_id is not null and not exists(select 1 from public.vendor_product_categories category
      where category.id=new.vendor_product_category_id and category.vendor_id=new.vendor_id and category.is_active) then
    raise exception 'The internal category must belong to the selected store' using errcode='23514';
  end if;
  if new.category_id is not null then
    if not exists(select 1 from public.vendor_categories vendor_category join public.categories category
        on category.id=vendor_category.category_id
      where vendor_category.vendor_id=new.vendor_id and vendor_category.category_id=new.category_id and category.is_active) then
      raise exception 'The platform category must belong to the selected store' using errcode='23514';
    end if;
  elsif new.vendor_product_category_id is null then
    raise exception 'A product must belong to a store category' using errcode='23514';
  end if;
  return new;
end;
$function$

