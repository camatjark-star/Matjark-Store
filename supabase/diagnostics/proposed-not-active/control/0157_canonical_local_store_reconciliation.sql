begin;

-- Reconcile the local storefront to the canonical design without changing
-- historical migrations or product, source, variant, order, or supplier ids.
insert into public.local_category_stores(category_id,store_slug,name,description,status)
values(
  null,
  'local-products',
  jsonb_build_object('ar','منتجات محلية','en','Local Products'),
  jsonb_build_object('ar','متجر المنصة المحلي','en','Local platform storefront'),
  'active'
)
on conflict(store_slug) do update set
  category_id=null,
  name=excluded.name,
  description=excluded.description,
  status='active',
  updated_at=now();

do $$
declare v_store_id uuid;
begin
  select id into strict v_store_id
  from public.local_category_stores
  where store_slug='local-products' and category_id is null and status='active';

  update public.products set
    local_store_id=v_store_id,
    updated_at=now()
  where catalog_scope='local'
    and vendor_id is null
    and (local_store_id is distinct from v_store_id or local_store_id is null);

  update public.carts set
    local_store_id=v_store_id,
    updated_at=now()
  where vendor_id is null
    and (local_store_id is null or local_store_id<>v_store_id);

  update public.orders set
    local_store_id=v_store_id,
    updated_at=now()
  where fulfillment_type='local'
    and vendor_id is null
    and (local_store_id is null or local_store_id<>v_store_id);

  update public.local_dropship_orders set
    local_store_id=v_store_id,
    updated_at=now()
  where vendor_id is null
    and (local_store_id is null or local_store_id<>v_store_id);

  update public.local_dropship_settlements set
    local_store_id=v_store_id
  where vendor_id is null
    and (local_store_id is null or local_store_id<>v_store_id);

  update public.local_category_stores set
    status='paused',
    updated_at=now()
  where id<>v_store_id
    and status='active';
end;
$$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='local_category_stores_canonical_scope_check'
      and conrelid='public.local_category_stores'::regclass
  ) then
    alter table public.local_category_stores
      add constraint local_category_stores_canonical_scope_check
      check ((store_slug='local-products' and category_id is null)
        or (store_slug<>'local-products' and category_id is not null));
  end if;
end;
$$;

create or replace function public.ensure_local_category_store(p_category_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare v_store_id uuid;
begin
  if p_category_id is null then
    raise exception 'A local product category is required' using errcode='23514';
  end if;
  if not exists (
    select 1
    from public.categories category
    where category.id=p_category_id
      and category.parent_id is null
      and category.is_active
  ) then
    raise exception 'Local product category must be an active main category' using errcode='23514';
  end if;
  select id into v_store_id
  from public.local_category_stores
  where store_slug='local-products'
    and category_id is null
    and status='active';
  if v_store_id is null then
    raise exception 'The central local storefront is unavailable' using errcode='23514';
  end if;
  return v_store_id;
end;
$$;
revoke all on function public.ensure_local_category_store(uuid) from public,anon,authenticated;
grant execute on function public.ensure_local_category_store(uuid) to authenticated;

create or replace function public.is_local_platform_product_public(p_product_id uuid)
returns boolean
language sql
stable
security definer
set search_path=''
as $$
  select exists(
    select 1
    from public.products product
    join public.local_dropship_platform_store_products listing
      on listing.product_id=product.id and listing.source_status='active'
    join public.local_dropship_products source
      on source.id=listing.source_product_id
    join public.local_dropship_providers provider
      on provider.id=source.provider_id and provider.integration_status='connected'
    join public.local_category_stores store
      on store.id=product.local_store_id
      and store.store_slug='local-products'
      and store.category_id is null
      and store.status='active'
    join public.categories category
      on category.id=product.category_id and category.is_active
    where product.id=p_product_id
      and product.catalog_scope='local'
      and product.vendor_id is null
      and product.admin_deleted_at is null
      and product.is_available
      and source.source_status='published'
      and source.provider_available
  );
$$;
revoke all on function public.is_local_platform_product_public(uuid) from public;
grant execute on function public.is_local_platform_product_public(uuid) to anon,authenticated;

drop policy if exists local_category_stores_public_select on public.local_category_stores;
create policy local_category_stores_public_select
on public.local_category_stores
for select
to anon,authenticated
using (
  status='active'
  and (
    (store_slug='local-products' and category_id is null)
    or (store_slug<>'local-products' and category_id is not null
      and exists(
        select 1
        from public.categories category
        where category.id=local_category_stores.category_id
          and category.is_active
      ))
  )
);

notify pgrst,'reload schema';
commit;
