begin;

-- The platform has one local storefront. Category remains on products and is
-- the storefront section; legacy per-category store rows are retained paused.
alter table public.local_category_stores alter column category_id drop not null;
insert into public.local_category_stores(category_id,store_slug,name,description,status)
values(null,'local-products',jsonb_build_object('ar','منتجات محلية','en','Local Products'),
  jsonb_build_object('ar','منتجات المنصة المحلية المعتمدة','en','Approved local platform products'),'active')
on conflict(store_slug) do update set category_id=null,
  name=excluded.name,description=excluded.description,status='active',updated_at=now();
do $$
begin
  if not exists(select 1 from pg_constraint where conname='local_category_stores_canonical_scope_check'
      and conrelid='public.local_category_stores'::regclass) then
    alter table public.local_category_stores add constraint local_category_stores_canonical_scope_check
      check ((store_slug='local-products' and category_id is null)
        or (store_slug<>'local-products' and category_id is not null));
  end if;
end;
$$;

drop policy if exists local_category_stores_public_select on public.local_category_stores;
create policy local_category_stores_public_select on public.local_category_stores for select to anon,authenticated
  using (status='active' and ((store_slug='local-products' and category_id is null)
    or (category_id is not null and exists(select 1 from public.categories category
      where category.id=local_category_stores.category_id and category.is_active))));

-- A cart's owner is one of: a merchant, a central local store, or the global catalog.
alter table public.carts
  add column if not exists local_store_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='carts_local_store_id_fkey' and conrelid='public.carts'::regclass
  ) then
    alter table public.carts add constraint carts_local_store_id_fkey
      foreign key (local_store_id) references public.local_category_stores(id) on delete restrict;
  end if;
end;
$$;
alter table public.carts drop constraint if exists carts_vendor_scope_coupon_check;
alter table public.carts drop constraint if exists carts_catalog_owner_check;
alter table public.carts add constraint carts_catalog_owner_check check (
  (vendor_id is not null and local_store_id is null)
  or (vendor_id is null and local_store_id is not null and coupon_id is null)
  or (vendor_id is null and local_store_id is null and coupon_id is null)
);
drop index if exists public.carts_user_global_unique;
create unique index carts_user_global_unique on public.carts(user_id)
  where vendor_id is null and local_store_id is null;
create unique index if not exists carts_user_local_store_unique on public.carts(user_id,local_store_id)
  where local_store_id is not null;

alter table public.orders add column if not exists local_store_id uuid;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='orders_local_store_id_fkey' and conrelid='public.orders'::regclass
  ) then
    alter table public.orders add constraint orders_local_store_id_fkey
      foreign key (local_store_id) references public.local_category_stores(id) on delete restrict;
  end if;
end;
$$;
create index if not exists orders_local_store_idx on public.orders(local_store_id,created_at desc)
  where local_store_id is not null;
alter table public.orders drop constraint if exists orders_delivery_driver_type_check;
alter table public.orders add constraint orders_delivery_driver_type_check
  check (delivery_driver_type in ('platform','store','global','carrier'));
alter table public.orders drop constraint if exists orders_single_driver_type_check;
alter table public.orders add constraint orders_single_driver_type_check check (
  (delivery_driver_type in ('global','carrier') and driver_id is null and store_driver_id is null)
  or (delivery_driver_type='platform' and store_driver_id is null)
  or (delivery_driver_type='store' and driver_id is null)
);
alter table public.orders drop constraint if exists orders_fulfillment_delivery_mode_check;
alter table public.orders add constraint orders_fulfillment_delivery_mode_check check (
  (fulfillment_type='global' and delivery_driver_type='global')
  or (fulfillment_type='local' and delivery_driver_type in ('platform','store','carrier'))
);
alter table public.orders drop constraint if exists orders_fulfillment_owner_check;
alter table public.orders add constraint orders_fulfillment_owner_check check (
  (fulfillment_type='local' and ((vendor_id is not null and local_store_id is null)
    or (vendor_id is null and local_store_id is not null)))
  or (fulfillment_type='global' and vendor_id is null and local_store_id is null)
);

-- Supplier fulfillment is independent of the storefront owner. Existing merchant
-- supplier rows retain vendor_id; central local rows use local_store_id.
alter table public.local_dropship_orders
  add column if not exists local_store_id uuid;
alter table public.local_dropship_orders alter column vendor_id drop not null;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='local_dropship_orders_local_store_id_fkey'
      and conrelid='public.local_dropship_orders'::regclass
  ) then
    alter table public.local_dropship_orders add constraint local_dropship_orders_local_store_id_fkey
      foreign key (local_store_id) references public.local_category_stores(id) on delete restrict;
  end if;
end;
$$;
alter table public.local_dropship_orders drop constraint if exists local_dropship_orders_catalog_owner_check;
alter table public.local_dropship_orders add constraint local_dropship_orders_catalog_owner_check
  check ((vendor_id is not null and local_store_id is null) or (vendor_id is null and local_store_id is not null));
create index if not exists local_dropship_orders_local_store_idx
  on public.local_dropship_orders(local_store_id,created_at desc);

alter table public.local_dropship_settlements add column if not exists local_store_id uuid;
alter table public.local_dropship_settlements alter column vendor_id drop not null;
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname='local_dropship_settlements_local_store_id_fkey'
      and conrelid='public.local_dropship_settlements'::regclass
  ) then
    alter table public.local_dropship_settlements add constraint local_dropship_settlements_local_store_id_fkey
      foreign key (local_store_id) references public.local_category_stores(id) on delete restrict;
  end if;
end;
$$;
alter table public.local_dropship_settlements drop constraint if exists local_dropship_settlements_catalog_owner_check;
alter table public.local_dropship_settlements add constraint local_dropship_settlements_catalog_owner_check
  check ((vendor_id is not null and local_store_id is null) or (vendor_id is null and local_store_id is not null));

drop policy if exists local_category_stores_staff_orders_read on public.local_category_stores;
create policy local_category_stores_staff_orders_read on public.local_category_stores for select to authenticated
  using (public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage'));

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
$$;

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
      on store.id=product.local_store_id and store.store_slug='local-products'
        and store.category_id is null and store.status='active'
    join public.categories category on category.id=product.category_id and category.is_active
    where product.id=p_product_id and product.catalog_scope='local' and product.vendor_id is null
      and product.admin_deleted_at is null and product.is_available
      and source.source_status='published' and source.provider_available
  );
$$;
revoke all on function public.is_local_platform_product_public(uuid) from public;
grant execute on function public.is_local_platform_product_public(uuid) to anon,authenticated;

do $$
declare v_store_id uuid;
begin
  select id into strict v_store_id from public.local_category_stores
    where store_slug='local-products' and category_id is null and status='active';
  update public.products product set local_store_id=v_store_id,updated_at=now()
    where product.catalog_scope='local' and product.vendor_id is null and product.local_store_id is not null
      and product.local_store_id is distinct from v_store_id;
  update public.local_category_stores set status='paused',updated_at=now()
    where id<>v_store_id and status='active';
end;
$$;

-- Future publishes and edits keep category sections separate from storefront identity.
do $$
declare
  v_definition text:=pg_get_functiondef('public.publish_local_dropship_product(uuid,uuid)'::regprocedure);
  v_old text;
begin
  v_definition:=replace(v_definition,E'\r\n',E'\n');
  v_old:=$old$
  v_store_slug := 'local-' || coalesce(nullif(trim(both '-' from regexp_replace(lower(coalesce(v_category.slug,'')),'[^a-z0-9-]+','-','g')),''),'category') || '-' || substr(replace(v_category.id::text,'-',''),1,8);
  insert into public.local_category_stores(category_id,store_slug,name,image_url,description,status)
    values(v_category.id,v_store_slug,jsonb_build_object('ar','منتجات محلية','en','Local Products'),v_category.image_url,jsonb_build_object('ar','منتجات الموردين المحليين المعتمدة','en','Approved local supplier products'),'active')
    on conflict(category_id) do update set updated_at=now()
    returning * into v_store;
$old$;
  if position(v_old in v_definition)=0 then
    raise exception 'Local supplier publish function changed; review central-store migration';
  end if;
  v_definition:=replace(v_definition,v_old,$new$
  select * into v_store from public.local_category_stores
    where store_slug='local-products' and category_id is null and status='active' for share;
  if not found then raise exception 'Central local storefront is unavailable' using errcode='23514'; end if;
$new$);
  v_old:=$old$if not found or v_source.source_status<> 'published' or not v_source.provider_available
    or v_source.supplier_cost_egp is null or v_source.supplier_cost_egp<=0
$old$;
  if position(v_old in v_definition)=0 then
    raise exception 'Local supplier publish availability check changed; review central-store migration';
  end if;
  v_definition:=replace(v_definition,v_old,$new$if not found or v_source.source_status<>'published' or not v_source.provider_available
    or not exists(select 1 from public.local_dropship_providers provider
      where provider.id=v_source.provider_id and provider.integration_status='connected')
    or v_source.supplier_cost_egp is null or v_source.supplier_cost_egp<=0
$new$);
  execute v_definition;
end;
$$;

drop policy if exists products_read_available on public.products;
create policy products_read_available on public.products for select to anon,authenticated using (
  (catalog_scope='local' and admin_deleted_at is null and is_available and (
    exists(select 1 from public.vendors vendor where vendor.id=products.vendor_id and vendor.status='approved')
    or (vendor_id is null and public.is_local_platform_product_public(products.id))))
  or (catalog_scope='global' and admin_deleted_at is null and is_available and public.is_global_product_public(products.id))
  or public.is_admin() or public.owns_vendor(vendor_id)
);

create or replace function public.add_catalog_product_to_cart(
  p_product_id uuid,
  p_variant_id uuid default null,
  p_quantity integer default 1
)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_user uuid:=auth.uid();
  v_product public.products%rowtype;
  v_cart_id uuid;
  v_item_id uuid;
  v_existing_quantity integer;
  v_selected_variant_id uuid:=p_variant_id;
  v_variant_count integer;
  v_active_variant_count integer;
begin
  if v_user is null or not public.is_active_account() then
    raise exception 'Active customer access required' using errcode='42501';
  end if;
  if p_product_id is null or p_quantity is null or p_quantity<1 or p_quantity>99 then
    raise exception 'Invalid product or quantity' using errcode='22023';
  end if;
  select * into v_product from public.products where id=p_product_id for share;
  if not found or v_product.admin_deleted_at is not null or not v_product.is_available then
    raise exception 'Product is unavailable' using errcode='23514';
  end if;
  select count(*)::integer,count(*) filter(where pv.is_available)::integer
    into v_variant_count,v_active_variant_count
    from public.product_variants pv where pv.product_id=v_product.id;
  if v_variant_count>0 and v_selected_variant_id is null then
    if v_active_variant_count<>1 then
      raise exception 'Select one available product option' using errcode='22023';
    end if;
    select pv.id into v_selected_variant_id
    from public.product_variants pv where pv.product_id=v_product.id and pv.is_available
    order by pv.is_default desc,pv.sort_order,pv.id limit 1;
  elsif v_variant_count=0 and v_selected_variant_id is not null then
    raise exception 'Selected option does not belong to this product' using errcode='23514';
  end if;

  if v_product.catalog_scope='global' then
    if v_product.vendor_id is not null or v_product.local_store_id is not null
      or not public.is_global_product_public(v_product.id) then
      raise exception 'Global product source is unavailable' using errcode='23514';
    end if;
    insert into public.carts(user_id,vendor_id,local_store_id,coupon_id)
      values(v_user,null,null,null)
      on conflict(user_id) where vendor_id is null and local_store_id is null
      do update set updated_at=now() returning id into v_cart_id;
  elsif v_product.catalog_scope='local' and v_product.vendor_id is not null and v_product.local_store_id is null then
    if not exists(select 1 from public.vendors v where v.id=v_product.vendor_id
      and v.status='approved' and v.is_open) then
      raise exception 'Store is unavailable' using errcode='23514';
    end if;
    insert into public.carts(user_id,vendor_id,local_store_id,coupon_id)
      values(v_user,v_product.vendor_id,null,null)
      on conflict(user_id,vendor_id) do update set updated_at=now()
      returning id into v_cart_id;
  elsif v_product.catalog_scope='local' and v_product.vendor_id is null and v_product.local_store_id is not null then
    if not public.is_local_platform_product_public(v_product.id) then
      raise exception 'Local platform product source is unavailable' using errcode='23514';
    end if;
    insert into public.carts(user_id,vendor_id,local_store_id,coupon_id)
      values(v_user,null,v_product.local_store_id,null)
      on conflict(user_id,local_store_id) where local_store_id is not null
      do update set updated_at=now() returning id into v_cart_id;
  else
    raise exception 'Product catalog identity is invalid' using errcode='23514';
  end if;

  select ci.id into v_item_id
  from public.cart_items ci
  where ci.cart_id=v_cart_id and ci.product_id=p_product_id
    and ci.variant_id is not distinct from v_selected_variant_id
  order by ci.id limit 1 for update;
  if found then
    select coalesce(sum(ci.quantity),0)::integer into v_existing_quantity
    from public.cart_items ci
    where ci.cart_id=v_cart_id and ci.product_id=p_product_id
      and ci.variant_id is not distinct from v_selected_variant_id;
    if v_existing_quantity+p_quantity>99 then
      raise exception 'Cart quantity exceeds the allowed maximum' using errcode='22023';
    end if;
    delete from public.cart_items ci where ci.cart_id=v_cart_id and ci.product_id=p_product_id
      and ci.variant_id is not distinct from v_selected_variant_id and ci.id<>v_item_id;
    update public.cart_items set quantity=v_existing_quantity+p_quantity,unit_price=0 where id=v_item_id;
  else
    insert into public.cart_items(cart_id,product_id,variant_id,quantity,unit_price)
      values(v_cart_id,p_product_id,v_selected_variant_id,p_quantity,0);
  end if;
  return v_cart_id;
end;
$$;
revoke all on function public.add_catalog_product_to_cart(uuid,uuid,integer) from public,anon;
grant execute on function public.add_catalog_product_to_cart(uuid,uuid,integer) to authenticated;

-- Older callers share the same source validation and cart identity.
create or replace function public.add_global_product_to_cart(
  p_product_id uuid,p_variant_id uuid default null,p_quantity integer default 1
)
returns uuid language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.products p where p.id=p_product_id and p.catalog_scope='global') then
    raise exception 'Global product is not available' using errcode='23514';
  end if;
  return public.add_catalog_product_to_cart(p_product_id,p_variant_id,p_quantity);
end;
$$;
revoke all on function public.add_global_product_to_cart(uuid,uuid,integer) from public,anon;
grant execute on function public.add_global_product_to_cart(uuid,uuid,integer) to authenticated;

create or replace function public.validate_cart_item_inventory()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare
  v_cart_vendor uuid;
  v_cart_local_store uuid;
  v_product_vendor uuid;
  v_product_local_store uuid;
  v_scope text;
  v_price numeric;
  v_discount numeric;
  v_stock integer;
  v_deleted_at timestamptz;
  v_available boolean;
  v_vendor_mode text;
  v_variant_count integer;
  v_active_count integer;
  v_delta numeric:=0;
  v_variant_stock integer;
  v_cart_product_quantity integer;
  v_cart_variant_quantity integer;
  v_is_supplier_product boolean:=false;
begin
  if new.quantity<1 or new.quantity>99 then
    raise exception 'Invalid cart quantity' using errcode='22023';
  end if;
  select c.vendor_id,c.local_store_id into v_cart_vendor,v_cart_local_store
    from public.carts c where c.id=new.cart_id and c.user_id=auth.uid() for update;
  if not found then raise exception 'Cart access required' using errcode='42501'; end if;
  select p.vendor_id,p.local_store_id,p.catalog_scope,p.price,p.discount_price,p.stock_quantity,
      p.admin_deleted_at,p.is_available
    into v_product_vendor,v_product_local_store,v_scope,v_price,v_discount,v_stock,v_deleted_at,v_available
    from public.products p where p.id=new.product_id for share;
  if not found then raise exception 'Product not found' using errcode='23514'; end if;
  if v_deleted_at is not null or not v_available then
    raise exception 'Product is unavailable' using errcode='23514';
  end if;

  if v_scope='global' then
    if v_product_vendor is not null or v_product_local_store is not null
      or v_cart_vendor is not null or v_cart_local_store is not null
      or not public.is_global_product_public(new.product_id) then
      raise exception 'Global product requires its global cart and active source' using errcode='23514';
    end if;
    v_vendor_mode:='tracked';
  elsif v_scope='local' and v_product_vendor is not null and v_product_local_store is null then
    if v_cart_vendor is distinct from v_product_vendor or v_cart_local_store is not null then
      raise exception 'Product belongs to a different store' using errcode='23514';
    end if;
    select v.inventory_mode into v_vendor_mode from public.vendors v
      where v.id=v_product_vendor and v.status='approved' and v.is_open for share;
    if not found then raise exception 'Store is unavailable' using errcode='23514'; end if;
    select exists(select 1 from public.local_dropship_store_products l
      where l.product_id=new.product_id and l.source_status='active') into v_is_supplier_product;
  elsif v_scope='local' and v_product_vendor is null and v_product_local_store is not null then
    if v_cart_vendor is not null or v_cart_local_store is distinct from v_product_local_store
      or not public.is_local_platform_product_public(new.product_id) then
      raise exception 'Local platform product requires its active local store cart' using errcode='23514';
    end if;
    v_vendor_mode:='tracked';
    v_is_supplier_product:=true;
  else
    raise exception 'Product catalog identity is invalid' using errcode='23514';
  end if;

  select coalesce(sum(ci.quantity),0)::integer+new.quantity into v_cart_product_quantity
  from public.cart_items ci
  where ci.cart_id=new.cart_id and ci.product_id=new.product_id
    and (new.id is null or ci.id<>new.id);

  select count(*)::integer,count(*) filter(where pv.is_available)::integer
    into v_variant_count,v_active_count from public.product_variants pv where pv.product_id=new.product_id;
  if v_variant_count>0 then
    if v_active_count=0 then raise exception 'No price option is available' using errcode='23514'; end if;
    if new.variant_id is null then
      if v_active_count>1 then raise exception 'A price option must be selected' using errcode='22023'; end if;
      select pv.id into new.variant_id from public.product_variants pv
        where pv.product_id=new.product_id and pv.is_available
        order by pv.is_default desc,pv.sort_order,pv.id limit 1 for share;
    end if;
    select pv.price_delta,pv.stock_quantity into v_delta,v_variant_stock
      from public.product_variants pv
      where pv.id=new.variant_id and pv.product_id=new.product_id and pv.is_available for share;
    if not found then
      raise exception 'Selected price option is unavailable or does not belong to this product' using errcode='23514';
    end if;
    select coalesce(sum(ci.quantity),0)::integer+new.quantity into v_cart_variant_quantity
    from public.cart_items ci
    where ci.cart_id=new.cart_id and ci.product_id=new.product_id and ci.variant_id=new.variant_id
      and (new.id is null or ci.id<>new.id);
    if v_scope='global' and v_variant_stock<v_cart_variant_quantity then
      raise exception 'Insufficient option stock' using errcode='P0001';
    end if;
    if v_scope='local' and v_product_vendor is null and v_variant_stock<v_cart_variant_quantity then
      raise exception 'Insufficient local option stock' using errcode='P0001';
    end if;
    if v_is_supplier_product and v_scope='local' then
      if v_product_vendor is null then
        if not exists(
          select 1 from public.local_dropship_platform_store_products link
          join public.local_dropship_platform_store_variants source_variant
            on source_variant.source_product_id=link.source_product_id
          where link.product_id=new.product_id and link.source_status='active'
            and source_variant.product_variant_id=new.variant_id and source_variant.provider_available
        ) then raise exception 'Supplier option is no longer available' using errcode='23514'; end if;
      elsif not exists(
        select 1 from public.local_dropship_store_products link
        join public.local_dropship_store_product_variants source_variant on source_variant.store_product_id=link.id
        where link.product_id=new.product_id and link.source_status='active'
          and source_variant.product_variant_id=new.variant_id and source_variant.provider_available
      ) then
        raise exception 'Supplier option is no longer available' using errcode='23514';
      end if;
    end if;
  elsif new.variant_id is not null then
    raise exception 'Selected price option does not belong to this product' using errcode='23514';
  end if;
  if v_vendor_mode='tracked' and v_stock<v_cart_product_quantity then
    raise exception 'Insufficient stock' using errcode='P0001';
  end if;
  new.unit_price:=v_price+coalesce(v_delta,0)
    +case when v_discount is not null and v_discount<v_price then v_discount-v_price else 0 end;
  if new.unit_price<=0 then raise exception 'Price must be positive' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function public.validate_cart_item_inventory() from public,anon,authenticated;
drop trigger if exists cart_items_inventory_guard on public.cart_items;
create trigger cart_items_inventory_guard before insert or update of cart_id,product_id,quantity,variant_id,unit_price
  on public.cart_items for each row execute function public.validate_cart_item_inventory();

-- Keep the existing checkout calculation, coupon allocation, invoice rounding,
-- payment records and parent order idempotency. Extend its local grouping key
-- from merchant-only to (merchant, central local store).
do $$
declare
  v_def text:=pg_get_functiondef('public.create_parent_order_with_options_local(uuid,text,text)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  v_old:=$old$  perform ci.id from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer order by ci.id for update of ci;$old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout cart-lock sequence changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  perform ci.id from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer order by ci.id for update of ci;
  -- Re-run the BEFORE trigger so totals use current server-side product,
  -- discount and option prices, and source and stock are checked again.
  update public.cart_items item set unit_price=item.unit_price
    from public.carts cart where cart.id=item.cart_id and cart.user_id=v_customer;$new$);

  v_old:=$old$
    select p.vendor_id,c.vendor_id as cart_vendor_id,c.coupon_id,v.inventory_mode,
      round(sum(ci.quantity*ci.unit_price),2) as subtotal,
      round(sum(ci.quantity*ci.unit_price*p.tax_rate/100),2) as tax
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    join public.vendors v on v.id=p.vendor_id
    where c.user_id=v_customer group by p.vendor_id,c.vendor_id,c.coupon_id,v.inventory_mode order by p.vendor_id
  $old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout merchant grouping definition changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$
    select p.vendor_id,c.vendor_id as cart_vendor_id,p.local_store_id,c.local_store_id as cart_local_store_id,
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end as delivery_driver_type,
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then null::uuid else c.coupon_id end as coupon_id,
      coalesce(v.inventory_mode,'tracked') as inventory_mode,
      round(sum(ci.quantity*ci.unit_price),2) as subtotal,
      round(sum(ci.quantity*ci.unit_price*p.tax_rate/100),2) as tax
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.vendors v on v.id=p.vendor_id
    where c.user_id=v_customer
    group by p.vendor_id,c.vendor_id,p.local_store_id,c.local_store_id,
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then null::uuid else c.coupon_id end,
      coalesce(v.inventory_mode,'tracked'),
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end
    order by coalesce(p.vendor_id,p.local_store_id),
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end
  $new$);

  v_old:=$old$if v_vendor.vendor_id is distinct from v_vendor.cart_vendor_id then raise exception 'Cart store does not match its products'; end if;$old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout cart identity check changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$if v_vendor.vendor_id is distinct from v_vendor.cart_vendor_id
      or v_vendor.local_store_id is distinct from v_vendor.cart_local_store_id
      or (v_vendor.vendor_id is not null and v_vendor.local_store_id is not null) then
      raise exception 'Cart store does not match its products';
    end if;$new$);

  v_old:=$old$insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_zone_id,coupon_id,coupon_code)
      values(v_parent_id,v_customer,v_vendor.vendor_id,p_address_id,'pending',v_payment,'pending',v_vendor.subtotal,v_vendor.tax,v_vendor_delivery,v_discount,v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,nullif(trim(p_notes),''),v_child_delivery_zone_id,case when v_vendor.coupon_id is not null then v_coupon.id else null end,case when v_vendor.coupon_id is not null then v_coupon.code else null end)
      returning id into v_order_id;$old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout order insert changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$insert into public.orders(parent_order_id,customer_id,vendor_id,local_store_id,delivery_driver_type,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_zone_id,coupon_id,coupon_code)
      values(v_parent_id,v_customer,v_vendor.vendor_id,v_vendor.local_store_id,v_vendor.delivery_driver_type,p_address_id,'pending',v_payment,'pending',v_vendor.subtotal,v_vendor.tax,v_vendor_delivery,v_discount,v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,nullif(trim(p_notes),''),v_child_delivery_zone_id,case when v_vendor.coupon_id is not null then v_coupon.id else null end,case when v_vendor.coupon_id is not null then v_coupon.code else null end)
      returning id into v_order_id;$new$);

  v_old:=$old$
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      join public.vendors v on v.id=p.vendor_id
      left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id and vr.is_available
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
  $old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout order item source grouping changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      left join public.vendors v on v.id=p.vendor_id
      left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id and vr.is_available
      where c.user_id=v_customer
        and p.vendor_id is not distinct from v_vendor.vendor_id
        and p.local_store_id is not distinct from v_vendor.local_store_id
        and (case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
          where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
          then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end)=v_vendor.delivery_driver_type
  $new$);

  v_old:=$old$      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
        and (v_coupon.category_id is null or p.category_id=v_coupon.category_id)
        and (v_coupon.product_id is null or p.id=v_coupon.product_id);$old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout coupon eligibility definition changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
        and not exists(select 1 from public.local_dropship_store_products supplier_link
          where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        and (v_coupon.category_id is null or p.category_id=v_coupon.category_id)
        and (v_coupon.product_id is null or p.id=v_coupon.product_id);$new$);

  v_old:=$old$(v.inventory_mode='tracked') as inventory_tracked$old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout inventory snapshot changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$(coalesce(v.inventory_mode,'tracked')='tracked') as inventory_tracked$new$);

  -- Platform local catalog stock is tracked by the platform, with its selected
  -- public variant stock reserved atomically as part of the same order txn.
  v_old:=$old$  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;$old$;
  if position(v_old in v_def)=0 then raise exception 'Checkout cart cleanup changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$
  update public.products p set stock_quantity=p.stock_quantity-local_items.quantity,updated_at=now()
    from (
      select ci.product_id,sum(ci.quantity)::integer as quantity
      from public.cart_items ci join public.carts c on c.id=ci.cart_id
      join public.products item on item.id=ci.product_id
      where c.user_id=v_customer and item.catalog_scope='local'
        and item.vendor_id is null and item.local_store_id is not null
      group by ci.product_id
    ) local_items
    where p.id=local_items.product_id and p.stock_quantity>=local_items.quantity and p.is_available;
  get diagnostics v_updated=row_count;
  if v_updated<>(
    select count(distinct ci.product_id)::integer
    from public.cart_items ci join public.carts c on c.id=ci.cart_id
    join public.products item on item.id=ci.product_id
    where c.user_id=v_customer and item.catalog_scope='local'
      and item.vendor_id is null and item.local_store_id is not null
  ) then raise exception 'Local product stock changed while placing the order'; end if;

  update public.product_variants pv set stock_quantity=pv.stock_quantity-local_options.quantity
    from (
      select ci.variant_id,sum(ci.quantity)::integer as quantity
      from public.cart_items ci join public.carts c on c.id=ci.cart_id
      join public.products item on item.id=ci.product_id
      where c.user_id=v_customer and ci.variant_id is not null and item.catalog_scope='local'
        and item.vendor_id is null and item.local_store_id is not null
      group by ci.variant_id
    ) local_options
    where pv.id=local_options.variant_id and pv.stock_quantity>=local_options.quantity and pv.is_available;
  get diagnostics v_updated=row_count;
  if v_updated<>(
    select count(distinct ci.variant_id)::integer
    from public.cart_items ci join public.carts c on c.id=ci.cart_id
    join public.products item on item.id=ci.product_id
    where c.user_id=v_customer and ci.variant_id is not null and item.catalog_scope='local'
      and item.vendor_id is null and item.local_store_id is not null
  ) then raise exception 'Local option stock changed while placing the order'; end if;

  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;$new$);
  execute v_def;
end;
$$;

-- The existing cancellation trigger restores tracked product stock. Central
-- local checkout also reserves variant stock, so restore those variant units
-- on the same one-time transition to cancelled.
create or replace function public.restore_cancelled_local_variant_inventory()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status='cancelled' and old.status is distinct from new.status
    and new.fulfillment_type='local' and new.vendor_id is null and new.local_store_id is not null then
    update public.product_variants variant set stock_quantity=variant.stock_quantity+cancelled_variants.quantity
    from (
      select item.variant_id,sum(item.quantity)::integer as quantity
      from public.order_items item
      where item.order_id=new.id and item.variant_id is not null
      group by item.variant_id
    ) cancelled_variants
    where variant.id=cancelled_variants.variant_id;
  end if;
  return new;
end;
$$;
revoke all on function public.restore_cancelled_local_variant_inventory() from public,anon,authenticated;
drop trigger if exists restore_cancelled_local_variant_inventory on public.orders;
create trigger restore_cancelled_local_variant_inventory after update of status on public.orders
  for each row execute function public.restore_cancelled_local_variant_inventory();

create or replace function public.snapshot_vendor_delivery_driver_mode()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.fulfillment_type='global' then
    new.vendor_id:=null;
    new.local_store_id:=null;
    new.delivery_driver_type:='global';
    new.driver_id:=null;
    new.store_driver_id:=null;
  elsif new.vendor_id is not null and new.local_store_id is null then
    new.fulfillment_type:='local';
    if new.delivery_driver_type='carrier' then
      new.store_driver_id:=null;
    else
      select coalesce(v.delivery_driver_mode,'platform') into new.delivery_driver_type
        from public.vendors v where v.id=new.vendor_id;
      new.delivery_driver_type:=coalesce(new.delivery_driver_type,'platform');
    end if;
  elsif new.vendor_id is null and new.local_store_id is not null then
    new.fulfillment_type:='local';
    new.delivery_driver_type:='carrier';
    new.store_driver_id:=null;
  else
    raise exception 'Order catalog identity is invalid' using errcode='23514';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_snapshot_delivery_driver_mode on public.orders;
create trigger orders_snapshot_delivery_driver_mode before insert on public.orders
  for each row execute function public.snapshot_vendor_delivery_driver_mode();

create or replace function public.require_open_vendor_for_order()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if public.is_admin() then return new; end if;
  if new.fulfillment_type='global'
     and coalesce(current_setting('matjark.global_checkout_rpc',true),'')='on' then
    return new;
  end if;
  if new.vendor_id is not null and new.local_store_id is null then
    if not exists(select 1 from public.vendors v where v.id=new.vendor_id and v.status='approved' and v.is_open) then
      raise exception 'This store is currently closed or unavailable' using errcode='23514';
    end if;
  elsif new.vendor_id is null and new.local_store_id is not null then
    if not exists(select 1 from public.local_category_stores s
      where s.id=new.local_store_id and s.store_slug='local-products'
        and s.category_id is null and s.status='active') then
      raise exception 'The local platform store is currently unavailable' using errcode='23514';
    end if;
  else
    raise exception 'Order catalog identity is invalid' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.require_open_vendor_for_order() from public,anon,authenticated;

create or replace function public.local_dropship_get_cart_payment_policy()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $$
declare
  v_actor uuid:=auth.uid();
  v_has_local boolean:=false;
  v_cash_allowed boolean:=true;
  v_blocked_names jsonb:='[]'::jsonb;
begin
  if v_actor is null or not public.is_active_account() then
    raise exception 'Active customer access required' using errcode='42501';
  end if;
  with supplier_ids as (
    select distinct source.provider_id
    from public.carts c join public.cart_items ci on ci.cart_id=c.id
    join public.local_dropship_store_products link on link.product_id=ci.product_id and link.source_status='active'
    join public.local_dropship_products source on source.id=link.source_product_id
    where c.user_id=v_actor
    union
    select distinct source.provider_id
    from public.carts c join public.cart_items ci on ci.cart_id=c.id
    join public.local_dropship_platform_store_products link on link.product_id=ci.product_id and link.source_status='active'
    join public.local_dropship_products source on source.id=link.source_product_id
    where c.user_id=v_actor
  )
  select exists(select 1 from supplier_ids) into v_has_local;
  with supplier_ids as (
    select distinct source.provider_id
    from public.carts c join public.cart_items ci on ci.cart_id=c.id
    join public.local_dropship_store_products link on link.product_id=ci.product_id and link.source_status='active'
    join public.local_dropship_products source on source.id=link.source_product_id
    where c.user_id=v_actor
    union
    select distinct source.provider_id
    from public.carts c join public.cart_items ci on ci.cart_id=c.id
    join public.local_dropship_platform_store_products link on link.product_id=ci.product_id and link.source_status='active'
    join public.local_dropship_products source on source.id=link.source_product_id
    where c.user_id=v_actor
  )
  select coalesce(bool_and(provider.integration_status='connected' and provider.customer_cod_supported),true),
      coalesce(jsonb_agg(provider.display_name order by provider.display_name)
        filter(where provider.integration_status<>'connected' or not provider.customer_cod_supported),'[]'::jsonb)
    into v_cash_allowed,v_blocked_names
    from supplier_ids ids join public.local_dropship_providers provider on provider.id=ids.provider_id;
  return jsonb_build_object(
    'has_local_dropship_items',v_has_local,
    'cash_allowed',case when v_has_local then coalesce(v_cash_allowed,false) else true end,
    'blocked_provider_names',coalesce(v_blocked_names,'[]'::jsonb)
  );
end;
$$;
revoke all on function public.local_dropship_get_cart_payment_policy() from public,anon;
grant execute on function public.local_dropship_get_cart_payment_policy() to authenticated;

create or replace function public.enqueue_local_dropship_order_item_row(p_item public.order_items)
returns void
language plpgsql
security definer
set search_path=''
as $$
declare
  v_order public.orders%rowtype;
  v_source public.local_dropship_products%rowtype;
  v_merchant_link public.local_dropship_store_products%rowtype;
  v_platform_link public.local_dropship_platform_store_products%rowtype;
  v_supplier_order_id uuid;
  v_external_variant_id text;
  v_supplier_cost numeric;
  v_is_platform_local boolean:=false;
begin
  select * into v_order from public.orders where id=p_item.order_id;
  if not found or v_order.fulfillment_type<>'local' then return; end if;
  if v_order.vendor_id is not null and v_order.local_store_id is null then
    select * into v_merchant_link from public.local_dropship_store_products
      where product_id=p_item.product_id and vendor_id=v_order.vendor_id and source_status='active';
    if not found then return; end if;
    select * into v_source from public.local_dropship_products where id=v_merchant_link.source_product_id;
    v_supplier_cost:=v_merchant_link.supplier_cost_snapshot;
  elsif v_order.vendor_id is null and v_order.local_store_id is not null then
    select * into v_platform_link from public.local_dropship_platform_store_products
      where product_id=p_item.product_id and source_status='active';
    if not found then return; end if;
    v_is_platform_local:=true;
    select * into v_source from public.local_dropship_products where id=v_platform_link.source_product_id;
    v_supplier_cost:=v_platform_link.supplier_cost_snapshot;
  else
    return;
  end if;
  if v_source.id is null or v_source.source_status<>'published' or not v_source.provider_available then
    raise exception 'Local supplier source is no longer available' using errcode='23514';
  end if;
  if not exists(select 1 from public.local_dropship_providers provider
      where provider.id=v_source.provider_id and provider.integration_status='connected') then
    raise exception 'Local supplier platform is not connected' using errcode='23514';
  end if;
  if lower(coalesce(v_order.payment_status::text,''))<>'paid'
    and lower(coalesce(v_order.payment_method::text,'')) not in ('cash','cod','cash_on_delivery') then
    return;
  end if;
  if p_item.variant_id is not null then
    if v_is_platform_local then
      select source_variant.external_variant_id,source_variant.supplier_cost_snapshot
        into v_external_variant_id,v_supplier_cost
      from public.local_dropship_platform_store_variants source_variant
      where source_variant.source_product_id=v_source.id
        and source_variant.product_variant_id=p_item.variant_id and source_variant.provider_available;
    else
      select source_variant.external_variant_id,coalesce(source_variant.supplier_cost_snapshot,v_supplier_cost)
        into v_external_variant_id,v_supplier_cost
      from public.local_dropship_store_product_variants source_variant
      where source_variant.store_product_id=v_merchant_link.id
        and source_variant.product_variant_id=p_item.variant_id and source_variant.provider_available;
    end if;
    if v_external_variant_id is null then
      raise exception 'Supplier variant is no longer available' using errcode='23514';
    end if;
  end if;
  if v_supplier_cost is null then
    raise exception 'Supplier cost snapshot is missing' using errcode='23514';
  end if;
  if lower(coalesce(v_order.payment_method::text,'')) in ('cash','cod','cash_on_delivery')
    and not exists(select 1 from public.local_dropship_providers provider
      where provider.id=v_source.provider_id and provider.integration_status='connected'
        and provider.customer_cod_supported) then
    raise exception 'Cash on delivery is not enabled for this local supplier' using errcode='23514';
  end if;

  insert into public.local_dropship_orders(order_id,vendor_id,local_store_id,provider_id,idempotency_key,status)
    values(v_order.id,v_order.vendor_id,v_order.local_store_id,v_source.provider_id,
      'order:'||v_order.id::text||':local:'||v_source.provider_id,'awaiting_dispatch')
    on conflict(order_id,provider_id) do update set updated_at=now()
    returning id into v_supplier_order_id;
  insert into public.local_dropship_order_items(
    supplier_order_id,order_item_id,source_product_id,external_product_id,external_variant_id,
    quantity,supplier_unit_cost,customer_unit_price
  ) values(
    v_supplier_order_id,p_item.id,v_source.id,v_source.external_product_id,v_external_variant_id,
    p_item.quantity,v_supplier_cost,p_item.unit_price
  ) on conflict(order_item_id) do nothing;
  update public.local_dropship_orders supplier_order set
    supplier_cost_total=(select coalesce(sum(i.supplier_unit_cost*i.quantity),0)
      from public.local_dropship_order_items i where i.supplier_order_id=supplier_order.id),
    customer_sales_total=(select coalesce(sum(i.customer_unit_price*i.quantity),0)
      from public.local_dropship_order_items i where i.supplier_order_id=supplier_order.id),
    updated_at=now()
  where supplier_order.id=v_supplier_order_id;
end;
$$;
revoke all on function public.enqueue_local_dropship_order_item_row(public.order_items) from public,anon,authenticated;

create or replace function public.enqueue_local_dropship_order_item()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  perform public.enqueue_local_dropship_order_item_row(new);
  return new;
end;
$$;
revoke all on function public.enqueue_local_dropship_order_item() from public,anon,authenticated;
drop trigger if exists local_dropship_order_item_enqueue on public.order_items;
create trigger local_dropship_order_item_enqueue after insert on public.order_items
  for each row execute function public.enqueue_local_dropship_order_item();

create or replace function public.get_my_local_supplier_order_tracking(p_order_id uuid)
returns table(provider_name text,shipping_status text,tracking_number text,tracking_url text,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
  select coalesce(provider.display_name,supplier_order.provider_id),supplier_order.status,
    supplier_order.tracking_number,supplier_order.tracking_url,supplier_order.updated_at
  from public.local_dropship_orders supplier_order
  join public.orders customer_order on customer_order.id=supplier_order.order_id
  left join public.local_dropship_providers provider on provider.id=supplier_order.provider_id
  where customer_order.id=p_order_id and customer_order.customer_id=auth.uid()
    and customer_order.fulfillment_type='local' and customer_order.delivery_driver_type='carrier'
    and customer_order.admin_deleted_at is null
  order by supplier_order.created_at,supplier_order.id;
$$;
revoke all on function public.get_my_local_supplier_order_tracking(uuid) from public,anon;
grant execute on function public.get_my_local_supplier_order_tracking(uuid) to authenticated;

-- Driver dispatch and assignment are reserved for registered merchant stores.
do $$
declare
  v_def text:=pg_get_functiondef('public.advance_platform_driver_dispatch(uuid)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  v_old:=$old$  if not found or v_order.delivery_driver_type<>'platform' or v_order.status in ('cancelled','delivered','refunded') then return 'cancelled'; end if;$old$;
  if position(v_old in v_def)=0 then raise exception 'Platform dispatch eligibility definition changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  if not found then return 'cancelled'; end if;
  if v_order.delivery_driver_type='carrier' or v_order.vendor_id is null or v_order.local_store_id is not null then
    return 'carrier_fulfilled';
  end if;
  if v_order.delivery_driver_type<>'platform' or v_order.status in ('cancelled','delivered','refunded') then return 'cancelled'; end if;$new$);
  v_old:=$old$  v_vendor public.vendors%rowtype;
$old$;
  if position(v_old in v_def)=0 then raise exception 'Platform dispatch declaration changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  v_vendor public.vendors%rowtype;
  v_delivery_city text;
$new$);
  v_old:=$old$  select * into v_vendor from public.vendors where id=v_order.vendor_id;
$old$;
  if position(v_old in v_def)=0 then raise exception 'Platform dispatch vendor lookup changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  select * into v_vendor from public.vendors where id=v_order.vendor_id;
  select a.city into v_delivery_city from public.addresses a where a.id=v_order.address_id;
$new$);
  v_old:=$old$      and exists(select 1 from unnest(d.work_areas) a where lower(btrim(a)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region))))
$old$;
  if position(v_old in v_def)=0 then raise exception 'Platform dispatch work-area match changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$      and exists(select 1 from unnest(d.work_areas) a where lower(btrim(a)) in (
        lower(btrim(coalesce(nullif(v_vendor.city,''),v_delivery_city))),
        lower(btrim(coalesce(nullif(v_vendor.region,''),v_delivery_city)))))
$new$);
  execute v_def;
end;
$$;

do $$
declare
  v_def text:=pg_get_functiondef('public.assign_order_driver(uuid,uuid)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  v_old:=$old$  if not found or v_order.delivery_driver_type<>'platform' or v_order.admin_deleted_at is not null
     or v_order.status in ('cancelled','delivered','refunded','out_for_delivery') then
$old$;
  if position(v_old in v_def)=0 then raise exception 'Manual driver assignment eligibility definition changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  if not found or v_order.vendor_id is null or v_order.local_store_id is not null
     or v_order.delivery_driver_type<>'platform' or v_order.admin_deleted_at is not null
     or v_order.status in ('cancelled','delivered','refunded','out_for_delivery') then
$new$);
  v_old:=$old$v_vendor public.vendors%rowtype;$old$;
  if position(v_old in v_def)=0 then raise exception 'Manual driver assignment declaration changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$v_vendor public.vendors%rowtype; v_delivery_city text;$new$);
  v_old:=$old$    select * into v_vendor from public.vendors where id=v_order.vendor_id;
$old$;
  if position(v_old in v_def)=0 then raise exception 'Manual driver assignment vendor lookup changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$    select * into v_vendor from public.vendors where id=v_order.vendor_id;
    select a.city into v_delivery_city from public.addresses a where a.id=v_order.address_id;
$new$);
  v_old:=$old$    if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region)))) then
$old$;
  if position(v_old in v_def)=0 then raise exception 'Manual driver assignment area match changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$    if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (
        lower(btrim(coalesce(nullif(v_vendor.city,''),v_delivery_city))),
        lower(btrim(coalesce(nullif(v_vendor.region,''),v_delivery_city))))) then
$new$);
  execute v_def;
end;
$$;

-- The same area check is repeated when a driver accepts an offer. Resolve the
-- customer city for central local orders, whose vendor_id is intentionally null.
do $$
declare
  v_def text:=pg_get_functiondef('public.respond_to_platform_driver_offer(uuid,text)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  v_old:=$old$  select * into v_order from public.orders where id=v_order_id for update;$old$;
  if position(v_old in v_def)=0 then raise exception 'Driver offer order lookup changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  select * into v_order from public.orders where id=v_order_id for update;
  if not found or v_order.vendor_id is null or v_order.local_store_id is not null
    or v_order.delivery_driver_type<>'platform' then
    raise exception 'Only registered merchant store orders can be accepted by drivers' using errcode='42501';
  end if;$new$);
  v_old:=$old$  v_vendor public.vendors%rowtype;
  v_version integer;$old$;
  if position(v_old in v_def)=0 then raise exception 'Driver-offer declaration changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  v_vendor public.vendors%rowtype;
  v_delivery_city text;
  v_version integer;$new$);
  v_old:=$old$  select * into v_vendor from public.vendors where id=v_order.vendor_id;
$old$;
  if position(v_old in v_def)=0 then raise exception 'Driver-offer vendor lookup changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  select * into v_vendor from public.vendors where id=v_order.vendor_id;
  select a.city into v_delivery_city from public.addresses a where a.id=v_order.address_id;
$new$);
  v_old:=$old$  if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region))))
$old$;
  if position(v_old in v_def)=0 then raise exception 'Driver-offer work-area match changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$  if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (
        lower(btrim(coalesce(nullif(v_vendor.city,''),v_delivery_city))),
        lower(btrim(coalesce(nullif(v_vendor.region,''),v_delivery_city)))))
$new$);
  execute v_def;
end;
$$;

create or replace function public.get_my_platform_driver_offers()
returns table(offer_id uuid,order_id uuid,order_number text,store_name text,
  pickup_city text,pickup_region text,delivery_city text,expires_at timestamptz,offered_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or public.current_app_role()<>'driver'::public.user_role
    or not exists(select 1 from public.driver_profiles d where d.user_id=auth.uid() and d.driver_type='platform') then
    raise exception 'Platform driver account required' using errcode='42501';
  end if;
  return query
    select offer.id,o.id,o.order_number,
      v.business_name,v.city,v.region,a.city,offer.expires_at,offer.offered_at
    from public.driver_delivery_offers offer
    join public.orders o on o.id=offer.order_id
    left join public.vendors v on v.id=o.vendor_id
    left join public.addresses a on a.id=o.address_id
    where offer.driver_id=auth.uid() and offer.status='offered' and offer.expires_at>now()
      and o.delivery_driver_type='platform' and o.driver_id is null
      and o.vendor_id is not null and o.local_store_id is null
      and o.status not in ('cancelled','delivered','refunded')
    order by offer.expires_at asc;
end;
$$;

create or replace function public.get_platform_driver_manual_queue()
returns table(order_id uuid,order_number text,vendor_id uuid,store_name text,city text,region text,
  created_at timestamptz,driver_id uuid,dispatch_status text,attempt_count integer)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then
    raise exception 'Driver management permission required' using errcode='42501';
  end if;
  return query
    select o.id,o.order_number,o.vendor_id,
      v.business_name,v.city,v.region,o.created_at,o.driver_id,
      coalesce(d.status,'manual_required'),coalesce(d.attempt_count,0)
    from public.orders o
    left join public.vendors v on v.id=o.vendor_id
    left join public.platform_delivery_dispatches d on d.order_id=o.id
    where o.delivery_driver_type='platform' and o.status in ('accepted','preparing','ready')
      and o.vendor_id is not null and o.local_store_id is null
      and o.driver_id is null and o.admin_deleted_at is null
      and (d.order_id is null or d.status='manual_required')
    order by o.created_at asc limit 300;
end;
$$;
revoke all on function public.get_platform_driver_manual_queue() from public,anon;
grant execute on function public.get_platform_driver_manual_queue() to authenticated;

-- Payment review needs the storefront identity to keep platform cash collection
-- with the administration while merchant cash remains on its existing path.
do $$
declare
  v_def text:=pg_get_functiondef('public.get_admin_payments_page(text,integer,integer)'::regprocedure);
  v_old text:=$old$select p.id,p.order_id,o.order_number,o.status::text as order_status,o.fulfillment_type,$old$;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  if position(v_old in v_def)=0 then raise exception 'Admin payment projection changed; review migration 0152'; end if;
  v_def:=replace(v_def,v_old,$new$select p.id,p.order_id,o.order_number,o.status::text as order_status,o.fulfillment_type,
      o.vendor_id,o.local_store_id,$new$);
  execute v_def;
end;
$$;

notify pgrst,'reload schema';

commit;



