begin;
select plan(16);

select ok(
  exists(select 1 from public.vendors where slug='local-products' and status='approved' and is_open
    and settings->>'platform_unified_store'='true'),
  'one approved open unified local-products store exists'
);
select is(
  (select business_name from public.vendors where slug='local-products'),
  'منتجات محلية',
  'the unified store uses the required public name'
);
select ok(to_regclass('public.local_dropship_store_products') is not null,'local source mappings remain in the existing catalog');
select ok(exists(select 1 from pg_trigger where tgname='local_dropship_unified_store_sync' and not tgisinternal),'local imports trigger automatic unified-store synchronization');
select ok(has_function_privilege('authenticated','public.set_local_dropship_product_category(uuid,uuid)','execute')
  and not has_function_privilege('anon','public.set_local_dropship_product_category(uuid,uuid)','execute'),
  'manual category assignment is restricted to authenticated catalog staff');

insert into public.categories(id,name,slug,is_active,sort_order)
values('00000000-0000-4000-8000-000000009a64','{"ar":"إلكترونيات اختبار","en":"Test Electronics"}'::jsonb,'test-electronics-unified',true,995)
on conflict(id) do update set name=excluded.name,slug=excluded.slug,is_active=true;

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values('00000000-0000-4000-8000-000000009a65','authenticated','authenticated','local-category-review@example.test','test',now(),'{}'::jsonb,now(),now(),false,false);
alter table public.profiles disable trigger user;
insert into public.profiles(id,email,full_name,role,is_active)
values('00000000-0000-4000-8000-000000009a65','local-category-review@example.test','Local Category Reviewer','super_admin',true)
on conflict(id) do update set role='super_admin',is_active=true;
alter table public.profiles enable trigger user;

update public.local_dropship_providers set integration_status='connected' where id='safka';
insert into public.local_dropship_products(
  provider_id,external_product_id,name,description,images,category_name,currency,
  source_price,supplier_cost_egp,manual_stock_quantity,provider_available,variants,source_status
) values(
  'safka','unified-fixture-safka','{"ar":"منتج موحد Safqa","en":"Unified Safqa Product"}'::jsonb,
  '{"ar":"وصف اختبار","en":"Test description"}'::jsonb,
  '["https://example.supabase.co/storage/v1/object/public/product-media/unified-fixture.png"]'::jsonb,
  'إلكترونيات اختبار','EGP',100,80,7,true,
  '[{"_id":"variant-safka-1","key":"أسود","supplier_cost_egp":80,"sale_price":100,"stock_quantity":7,"is_available":true}]'::jsonb,
  'published'
) on conflict(provider_id,external_product_id) do update
  set name=excluded.name,description=excluded.description,images=excluded.images,
      category_name=excluded.category_name,source_price=excluded.source_price,
      supplier_cost_egp=excluded.supplier_cost_egp,manual_stock_quantity=excluded.manual_stock_quantity,
      provider_available=excluded.provider_available,variants=excluded.variants,source_status='published';

select ok(
  exists(
    select 1
    from public.local_dropship_store_products sp
    join public.local_dropship_products source on source.id=sp.source_product_id
    join public.vendors store on store.id=sp.vendor_id
    join public.products p on p.id=sp.product_id
    where store.slug='local-products'
      and source.provider_id='safka'
      and source.external_product_id='unified-fixture-safka'
      and p.category_id='00000000-0000-4000-8000-000000009a64'
      and p.is_available
  ),
  'a published Safqa import is mapped automatically to the unified store and category'
);

select ok(
  exists(
    select 1
    from public.vendor_product_categories ipc
    join public.vendors store on store.id=ipc.vendor_id
    where store.slug='local-products'
      and ipc.name->>'ar'='إلكترونيات اختبار'
      and ipc.is_active
  ),
  'the unified store receives dynamic internal category sections'
);

insert into public.local_dropship_products(
  provider_id,external_product_id,name,description,images,category_name,currency,
  source_price,supplier_cost_egp,manual_stock_quantity,provider_available,variants,source_status
) values(
  'safka','unified-fixture-manual-category','{"ar":"منتج بلا تصنيف مورد","en":"Product without supplier category"}'::jsonb,
  '{"ar":"وصف اختبار","en":"Test description"}'::jsonb,
  '["https://example.supabase.co/storage/v1/object/public/product-media/manual-category.png"]'::jsonb,
  null,'EGP',120,90,3,true,'[]'::jsonb,'published'
);

select ok(
  not exists(
    select 1
    from public.local_dropship_store_products listing
    join public.local_dropship_products source on source.id=listing.source_product_id
    where source.external_product_id='unified-fixture-manual-category'
  ),
  'a source with no supplier category is retained until an operator selects a platform category'
);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009a65',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009a65","role":"authenticated"}',true);
select is(
  public.set_local_dropship_product_category(
    (select id from public.local_dropship_products where external_product_id='unified-fixture-manual-category'),
    '00000000-0000-4000-8000-000000009a64'
  ),
  true,
  'catalog staff can assign a manual platform category'
);
reset role;

select ok(
  exists(
    select 1
    from public.local_dropship_store_products listing
    join public.local_dropship_products source on source.id=listing.source_product_id
    join public.products product on product.id=listing.product_id
    where source.external_product_id='unified-fixture-manual-category'
      and source.manual_category_id='00000000-0000-4000-8000-000000009a64'
      and product.category_id='00000000-0000-4000-8000-000000009a64'
      and product.is_available
  ),
  'manual category selection immediately syncs the product into the matching unified-store section'
);

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009a65',true);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000009a65","role":"authenticated"}',true);
select public.set_local_dropship_product_category(
  (select id from public.local_dropship_products where external_product_id='unified-fixture-manual-category'),
  '00000000-0000-4000-8000-000000009a64'
);
reset role;

select is(
  (select count(*)
   from public.local_dropship_store_products listing
   join public.local_dropship_products source on source.id=listing.source_product_id
   where source.external_product_id='unified-fixture-manual-category'),
  1::bigint,
  'repeating manual category assignment does not duplicate the unified-store product'
);

update public.local_dropship_products
set source_price=125,supplier_cost_egp=85,manual_stock_quantity=9,
    variants='[{"_id":"variant-safka-1","key":"أسود","supplier_cost_egp":85,"sale_price":125,"stock_quantity":9,"is_available":true}]'::jsonb
where provider_id='safka' and external_product_id='unified-fixture-safka';

select is(
  (select count(*)
   from public.local_dropship_store_products sp
   join public.local_dropship_products source on source.id=sp.source_product_id
   join public.vendors store on store.id=sp.vendor_id
   where store.slug='local-products'
     and source.provider_id='safka'
     and source.external_product_id='unified-fixture-safka'),
  1::bigint,
  'reimporting and updating the same provider product does not duplicate it'
);

select is(
  (select p.price
   from public.local_dropship_store_products sp
   join public.local_dropship_products source on source.id=sp.source_product_id
   join public.products p on p.id=sp.product_id
   join public.vendors store on store.id=sp.vendor_id
   where store.slug='local-products'
     and source.provider_id='safka'
     and source.external_product_id='unified-fixture-safka'),
  125::numeric,
  'reimport updates the published product price'
);

update public.local_dropship_providers set integration_status='connected' where id='taager';
insert into public.local_dropship_products(
  provider_id,external_product_id,name,description,images,category_name,currency,
  source_price,supplier_cost_egp,manual_stock_quantity,provider_available,variants,source_status
) values(
  'taager','unified-fixture-taager','{"ar":"منتج موحد تاجر","en":"Unified Taager Product"}'::jsonb,
  '{"ar":"وصف تاجر","en":"Taager description"}'::jsonb,
  '["https://example.supabase.co/storage/v1/object/public/product-media/unified-taager.png"]'::jsonb,
  'إلكترونيات اختبار','EGP',90,70,4,true,'[]'::jsonb,'published'
) on conflict(provider_id,external_product_id) do update set
  name=excluded.name,description=excluded.description,images=excluded.images,
  category_name=excluded.category_name,source_price=excluded.source_price,
  supplier_cost_egp=excluded.supplier_cost_egp,manual_stock_quantity=excluded.manual_stock_quantity,
  provider_available=excluded.provider_available,source_status='published';

select ok(
  exists(
    select 1
    from public.local_dropship_store_products sp
    join public.local_dropship_products source on source.id=sp.source_product_id
    join public.vendors store on store.id=sp.vendor_id
    where store.slug='local-products'
      and source.provider_id='taager'
      and source.external_product_id='unified-fixture-taager'
  ),
  'multiple local providers use the same automatic unified-store synchronization'
);

update public.local_dropship_products
set source_status='paused'
where provider_id='safka' and external_product_id='unified-fixture-safka';

select ok(
  exists(
    select 1
    from public.local_dropship_store_products sp
    join public.local_dropship_products source on source.id=sp.source_product_id
    join public.products p on p.id=sp.product_id
    join public.vendors store on store.id=sp.vendor_id
    where store.slug='local-products'
      and source.provider_id='safka'
      and source.external_product_id='unified-fixture-safka'
      and sp.source_status='paused'
      and not p.is_available
  ),
  'paused imports keep their mapping and become unavailable without deleting the product'
);

update public.local_dropship_products
set source_status='published',provider_available=true
where provider_id='safka' and external_product_id='unified-fixture-safka';

select ok(
  exists(
    select 1
    from public.local_dropship_store_products sp
    join public.local_dropship_products source on source.id=sp.source_product_id
    join public.products p on p.id=sp.product_id
    join public.vendors store on store.id=sp.vendor_id
    where store.slug='local-products'
      and source.provider_id='safka'
      and source.external_product_id='unified-fixture-safka'
      and sp.source_status='active'
      and p.is_available
  ),
  'republishing restores availability without recreating the source product'
);

select * from finish();
rollback;
