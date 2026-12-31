begin;

-- Restore one "Local Products" storefront per category. The legacy central
-- row is retained for references, but products and new orders use category rows.
create or replace function public.ensure_local_category_store(p_category_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_root_id uuid;
  v_category public.categories%rowtype;
  v_store_id uuid;
  v_slug text;
begin
  if p_category_id is null then
    raise exception 'A local product category is required' using errcode='23514';
  end if;

  v_root_id:=public.global_root_category_id(p_category_id);
  if v_root_id is null or v_root_id is distinct from p_category_id then
    raise exception 'Local product category must be an active main category' using errcode='23514';
  end if;

  select * into v_category
  from public.categories
  where id=p_category_id and is_active and parent_id is null;
  if not found then
    raise exception 'Local product main category was not found' using errcode='23514';
  end if;

  v_slug:='local-'||coalesce(
    nullif(trim(both '-' from left(regexp_replace(lower(coalesce(v_category.slug,'')),'[^a-z0-9-]+','-','g'),48)),''),
    'category'
  )||'-'||left(replace(v_category.id::text,'-',''),12);

  insert into public.local_category_stores(category_id,store_slug,name,image_url,description,status)
  values(
    v_category.id,
    v_slug,
    jsonb_build_object('ar','منتجات محلية','en','Local Products'),
    v_category.image_url,
    jsonb_build_object(
      'ar','منتجات الموردين المحليين المعتمدة في هذا القسم',
      'en','Approved local supplier products in this category'
    ),
    'active'
  )
  on conflict(category_id) do update set
    name=excluded.name,
    image_url=excluded.image_url,
    description=excluded.description,
    status='active',
    updated_at=now()
  returning id into v_store_id;

  return v_store_id;
end;
$$;
revoke all on function public.ensure_local_category_store(uuid) from public,anon,authenticated;

create or replace function public.enforce_product_vendor_category()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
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
    if new.local_store_id is null or new.vendor_product_category_id is not null or new.category_id is null
      or not exists(select 1 from public.local_category_stores store
        where store.id=new.local_store_id and store.category_id=new.category_id)
      or not exists(select 1 from public.categories category where category.id=new.category_id) then
      raise exception 'A local platform product must use the store for its category' using errcode='23514';
    end if;
    return new;
  end if;

  if tg_op='UPDATE' and old.category_id is null and old.vendor_product_category_id is null
    and new.category_id is null and new.vendor_product_category_id is null and new.vendor_id=old.vendor_id then
    return new;
  end if;
  if new.local_store_id is not null then
    raise exception 'Merchant products cannot use a local platform store' using errcode='23514';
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
$$;

drop policy if exists local_category_stores_public_select on public.local_category_stores;
create policy local_category_stores_public_select on public.local_category_stores for select to anon,authenticated
  using (status='active' and category_id is not null
    and exists(select 1 from public.categories category
      where category.id=local_category_stores.category_id and category.is_active));

-- Restore/reactivate category stores for existing platform products, preserving
-- product, source, variant, and order identifiers.
insert into public.local_category_stores(category_id,store_slug,name,image_url,description,status)
select category.id,
  'local-'||coalesce(nullif(trim(both '-' from left(regexp_replace(lower(coalesce(category.slug,'')),'[^a-z0-9-]+','-','g'),48)),''),'category')
    ||'-'||left(replace(category.id::text,'-',''),12),
  jsonb_build_object('ar','منتجات محلية','en','Local Products'),
  category.image_url,
  jsonb_build_object('ar','منتجات الموردين المحليين المعتمدة في هذا القسم','en','Approved local supplier products in this category'),
  case when category.is_active then 'active' else 'paused' end
from public.categories category
where exists(
  select 1 from public.products product
  where product.catalog_scope='local' and product.vendor_id is null and product.category_id=category.id
)
on conflict(category_id) do update set
  name=excluded.name,
  image_url=excluded.image_url,
  description=excluded.description,
  status=excluded.status,
  updated_at=now();

update public.products product
set local_store_id=store.id,updated_at=now()
from public.local_category_stores store
where product.catalog_scope='local' and product.vendor_id is null
  and product.category_id=store.category_id
  and product.local_store_id is distinct from store.id;

update public.local_category_stores
set status='paused',updated_at=now()
where store_slug='local-products' and category_id is null and status<>'paused';

create or replace function public.is_local_platform_product_public(p_product_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.products product
    join public.local_dropship_platform_store_products listing
      on listing.product_id=product.id and listing.source_status='active'
    join public.local_dropship_products source on source.id=listing.source_product_id
    join public.local_dropship_providers provider
      on provider.id=source.provider_id and provider.integration_status='connected'
    join public.local_category_stores store
      on store.id=product.local_store_id and store.category_id=product.category_id and store.status='active'
    join public.categories category
      on category.id=product.category_id and category.is_active
    where product.id=p_product_id and product.catalog_scope='local' and product.vendor_id is null
      and product.admin_deleted_at is null and product.is_available
      and source.source_status='published' and source.provider_available
  );
$$;
revoke all on function public.is_local_platform_product_public(uuid) from public;
grant execute on function public.is_local_platform_product_public(uuid) to anon,authenticated;

create or replace function public.require_open_vendor_for_order()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if public.is_admin() then return new; end if;
  if new.fulfillment_type='global'
     and coalesce(current_setting('matjark.global_checkout_rpc',true),'')='on' then
    return new;
  end if;
  if new.vendor_id is not null and new.local_store_id is null then
    if not exists(select 1 from public.vendors vendor
      where vendor.id=new.vendor_id and vendor.status='approved' and vendor.is_open) then
      raise exception 'This store is currently closed or unavailable' using errcode='23514';
    end if;
  elsif new.vendor_id is null and new.local_store_id is not null then
    if not exists(select 1 from public.local_category_stores store
      join public.categories category on category.id=store.category_id and category.is_active
      where store.id=new.local_store_id and store.category_id is not null and store.status='active') then
      raise exception 'The local category store is currently unavailable' using errcode='23514';
    end if;
  else
    raise exception 'Order catalog identity is invalid' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.require_open_vendor_for_order() from public,anon,authenticated;

-- Support databases at either the original per-category publish function or
-- the later central-store function without editing either historical migration.
do $$
declare
  v_definition text:=pg_get_functiondef('public.publish_local_dropship_product(uuid,uuid)'::regprocedure);
  v_canonical text;
  v_category_start integer;
  v_category_end integer;
  v_tail text:='returning * into v_store;';
  v_condition text;
begin
  v_definition:=replace(v_definition,E'\r\n',E'\n');

  v_canonical:=$canonical$
  select * into v_store from public.local_category_stores
    where store_slug='local-products' and category_id is null and status='active' for share;
  if not found then raise exception 'Central local storefront is unavailable' using errcode='23514'; end if;
$canonical$;
  if position(v_canonical in v_definition)>0 then
    v_definition:=replace(v_definition,v_canonical,$per_category$
  perform public.ensure_local_category_store(v_category.id);
  select * into v_store from public.local_category_stores
    where category_id=v_category.id and status='active' for share;
  if not found then raise exception 'The local category store is unavailable' using errcode='23514'; end if;
$per_category$);
  else
    v_category_start:=position('  v_store_slug :=' in v_definition);
    if v_category_start=0 then
      raise exception 'Local supplier publish function changed; review category-store migration';
    end if;
    v_category_end:=position(v_tail in substring(v_definition from v_category_start));
    if v_category_end=0 then
      raise exception 'Local supplier category store assignment changed; review category-store migration';
    end if;
    v_definition:=substring(v_definition from 1 for v_category_start-1)
      || E'  perform public.ensure_local_category_store(v_category.id);\n'
      || E'  select * into v_store from public.local_category_stores\n'
      || E'    where category_id=v_category.id and status=''active'' for share;\n'
      || E'  if not found then raise exception ''The local category store is unavailable'' using errcode=''23514''; end if;'
      || substring(v_definition from v_category_start+v_category_end+length(v_tail)-1);
  end if;

  if position('provider.integration_status=''connected''' in v_definition)=0 then
    v_condition:='if not found or v_source.source_status<> ''published'' or not v_source.provider_available';
    if position(v_condition in v_definition)=0 then
      v_condition:='if not found or v_source.source_status<>''published'' or not v_source.provider_available';
    end if;
    if position(v_condition in v_definition)=0 then
      raise exception 'Local supplier publish availability check changed; review provider approval migration';
    end if;
    v_definition:=replace(v_definition,v_condition,v_condition||E'\n    or not exists(select 1 from public.local_dropship_providers provider\n'
      ||'      where provider.id=v_source.provider_id and provider.integration_status=''connected'')');
  end if;

  execute v_definition;
end;
$$;

notify pgrst,'reload schema';
commit;
