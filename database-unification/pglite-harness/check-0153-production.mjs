import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const read = async (path) => (await readFile(new URL(path, import.meta.url), "utf8")).replace(/^\uFEFF/, "");
const carrierMigration = await read("../../Matjark-Control/supabase/migrations/0153_local_supplier_carrier_routing.sql");
const categoryMigration = await read("../../Matjark-Control/supabase/migrations/0154_route_supplier_categories_to_canonical_store.sql");
const mappingVisibilityMigration = await read("../../Matjark-Control/supabase/migrations/0155_admin_read_local_supplier_product_mappings.sql");
const localCategoryStoreMigration = await read("../../Matjark-Control/supabase/migrations/0156_local_supplier_category_stores_all_connected_providers.sql");
const productionFunctions = "../remote-functions/production-2026-12-31/";
const checkoutFunction = await read(productionFunctions + "create_parent_order_with_options_local.sql");
const dispatchFunction = await read(productionFunctions + "advance_platform_driver_dispatch.sql");
const assignFunction = await read(productionFunctions + "assign_order_driver.sql");
const offerFunction = await read(productionFunctions + "respond_to_platform_driver_offer.sql");
const snapshotFunction = await read(productionFunctions + "snapshot_vendor_delivery_driver_mode.sql");
const enqueueFunction = await read(productionFunctions + "enqueue_local_dropship_order_item_row.sql");
const rootCategoryFunction = await read(productionFunctions + "global_root_category_id.sql");
const ensureLocalStoreFunction = await read(productionFunctions + "ensure_local_category_store.sql");
const assignLocalCategoryFunction = await read(productionFunctions + "set_local_dropship_product_category.sql");
const productCategoryGuardFunction = await read(productionFunctions + "enforce_product_vendor_category.sql");
const publishFunction = await read("../remote-functions/publish_local_dropship_product.sql");
const historicalCheckoutIdempotency = await read("../../supabase/migrations/0097_checkout_idempotency.sql");
const replaySafeCheckoutWrapper = await read("../../supabase/migrations/0106_checkout_replay_cart_cleanup.sql");
const idempotencyStart = historicalCheckoutIdempotency.indexOf("create function public.create_parent_order_with_options(");
const idempotencyEnd = historicalCheckoutIdempotency.indexOf("create or replace function public.create_parent_order(", idempotencyStart);
assert.ok(idempotencyStart >= 0 && idempotencyEnd > idempotencyStart);
const idempotencyImplementation = historicalCheckoutIdempotency
  .slice(idempotencyStart, idempotencyEnd)
  .replace("create function public.create_parent_order_with_options(", "create or replace function public.create_parent_order_with_options_idempotent_v1(");
const replayWrapperStart = replaySafeCheckoutWrapper.indexOf("create function public.create_parent_order_with_options(");
const replayWrapperEnd = replaySafeCheckoutWrapper.indexOf("notify pgrst", replayWrapperStart);
assert.ok(replayWrapperStart >= 0 && replayWrapperEnd > replayWrapperStart);
const replayWrapperDefinition = replaySafeCheckoutWrapper
  .slice(replayWrapperStart, replayWrapperEnd)
  .replace("create function public.create_parent_order_with_options(", "create or replace function public.create_parent_order_with_options(");

await database.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create type public.user_role as enum ('super_admin','admin','driver','customer');
  create type public.payment_method as enum ('cash','vodafone_cash','instapay');
  create function auth.uid() returns uuid language sql stable as $$
    select coalesce(nullif(current_setting('request.jwt.claim.sub',true),'')::uuid,'00000000-0000-0000-0000-000000000001'::uuid)
  $$;
  create function public.is_active_account() returns boolean language sql stable as $$ select true $$;
  create function public.current_app_role() returns public.user_role language sql stable as $$ select 'super_admin'::public.user_role $$;
  create function public.has_staff_permission(text) returns boolean language sql stable as $$ select true $$;
  create function public.is_admin() returns boolean language sql stable as $$ select false $$;
  create function public.owns_vendor(uuid) returns boolean language sql stable as $$ select false $$;
  create function public.is_global_product_public(uuid) returns boolean language sql stable as $$ select false $$;
  create function public.is_local_platform_product_public(uuid) returns boolean language sql stable as $$ select true $$;

  create table public.profiles(id uuid primary key,is_active boolean default true,role public.user_role default 'customer');
  create table public.categories(id uuid primary key,name jsonb,slug text,image_url text,is_active boolean not null default true,parent_id uuid);
  create table public.local_category_stores(
    id uuid primary key default gen_random_uuid(),category_id uuid unique references public.categories(id),
    store_slug text not null unique,name jsonb not null default '{"ar":"منتجات محلية","en":"Local Products"}',
    image_url text,description jsonb,status text not null default 'active',created_at timestamptz default now(),updated_at timestamptz default now(),
    check(status in ('active','paused'))
  );
  create table public.vendors(
    id uuid primary key,business_name text,city text,region text,status text default 'approved',is_open boolean default true,
    inventory_mode text default 'tracked',delivery_driver_mode text default 'platform'
  );
  create table public.vendor_product_categories(id uuid primary key,vendor_id uuid,is_active boolean default true);
  create table public.vendor_categories(vendor_id uuid,category_id uuid);
  create table public.products(
    id uuid primary key,vendor_id uuid references public.vendors(id),local_store_id uuid references public.local_category_stores(id),
    category_id uuid references public.categories(id),vendor_product_category_id uuid,catalog_scope text not null default 'local',
    admin_deleted_at timestamptz,is_available boolean not null default true,stock_quantity integer not null default 0,
    price numeric not null default 0,discount_price numeric,tax_rate numeric not null default 0,slug text,name jsonb,
    description jsonb,images jsonb,updated_at timestamptz default now(),
    check (((catalog_scope='local') and ((vendor_id is not null and local_store_id is null) or (vendor_id is null and local_store_id is not null)))
      or (catalog_scope='global' and vendor_id is null and local_store_id is null))
  );
  create table public.product_variants(
    id uuid primary key default gen_random_uuid(),product_id uuid not null references public.products(id),name jsonb,
    price_delta numeric not null default 0,is_available boolean not null default true,stock_quantity integer not null default 0,
    is_default boolean not null default false,sort_order integer not null default 0,sku text,barcode text
  );
  create table public.coupons(id uuid primary key,vendor_id uuid,code text,is_active boolean default true,starts_at timestamptz default now(),
    ends_at timestamptz,usage_limit integer,used_count integer default 0,per_customer_limit integer,min_order_amount numeric default 0,
    max_discount_amount numeric,discount_type text,discount_value numeric,category_id uuid,product_id uuid);
  create table public.carts(
    id uuid primary key default gen_random_uuid(),user_id uuid not null,vendor_id uuid references public.vendors(id),local_store_id uuid,coupon_id uuid,
    notes text,tip_amount numeric default 0,created_at timestamptz default now(),updated_at timestamptz default now(),
    unique(user_id,vendor_id),check(vendor_id is not null or coupon_id is null)
  );
  create table public.cart_items(
    id uuid primary key default gen_random_uuid(),cart_id uuid not null references public.carts(id) on delete cascade,
    product_id uuid not null references public.products(id),variant_id uuid references public.product_variants(id),
    quantity integer not null default 1,unit_price numeric not null default 0
  );
  create table public.addresses(id uuid primary key,user_id uuid,city text);
  create table public.parent_orders(id uuid primary key default gen_random_uuid(),customer_id uuid,address_id uuid,payment_method text,status text,
    subtotal numeric default 0,tax_amount numeric default 0,delivery_fee numeric default 0,total_amount numeric default 0,discount_amount numeric default 0,
    order_number text,notes text);
  create table public.orders(
    id uuid primary key default gen_random_uuid(),order_number text unique,customer_id uuid,vendor_id uuid references public.vendors(id),local_store_id uuid,driver_id uuid,
    address_id uuid references public.addresses(id),status text default 'pending',payment_method text default 'cash',payment_status text default 'pending',
    subtotal numeric default 0,service_fee numeric default 0,tax_amount numeric default 0,delivery_fee numeric default 0,discount_amount numeric default 0,
    tip_amount numeric default 0,total_amount numeric default 0,notes text,accepted_at timestamptz,delivered_at timestamptz,
    created_at timestamptz default now(),updated_at timestamptz default now(),parent_order_id uuid,delivery_zone_id uuid,coupon_id uuid,coupon_code text,
    currency text default 'EGP',exchange_rate_to_base numeric default 1,admin_deleted_at timestamptz,admin_deleted_by uuid,
    driver_assignment_version integer default 0,driver_assigned_at timestamptz,driver_pickup_confirmed_at timestamptz,
    driver_delivery_completed_at timestamptz,delivery_driver_type text default 'platform',store_driver_id uuid,
    driver_dispatch_version integer default 0,driver_arrived_store_at timestamptz,driver_arrived_customer_at timestamptz,
    delivery_proof_path text,fulfillment_type text default 'local',
    constraint orders_fulfillment_owner_check
      check (((fulfillment_type='local') and ((vendor_id is not null and local_store_id is null) or (vendor_id is null and local_store_id is not null)))
        or ((fulfillment_type='global') and vendor_id is null and local_store_id is null)),
    check (fulfillment_type in ('local','global'))
  );
  create table public.payments(id uuid primary key default gen_random_uuid(),order_id uuid,method text,status text,amount numeric,currency text default 'EGP',
    payment_component text,raw_response jsonb,receipt_path text);
  create table public.order_items(
    id uuid primary key default gen_random_uuid(),order_id uuid not null references public.orders(id),product_id uuid not null references public.products(id),
    variant_id uuid references public.product_variants(id),product_name jsonb,quantity integer not null,unit_price numeric not null,
    tax_amount numeric default 0,discount_amount numeric default 0,total_amount numeric default 0,currency text default 'EGP',
    exchange_rate_to_base numeric default 1,inventory_tracked boolean default true,variant_name text
  );
  create table public.local_dropship_providers(id text primary key,display_name text,integration_status text,customer_cod_supported boolean default false);
  create table public.local_dropship_products(
    id uuid primary key default gen_random_uuid(),provider_id text,external_product_id text,external_sku text,source_status text,
    provider_available boolean default false,supplier_cost_egp numeric,manual_stock_quantity integer,variants jsonb default '[]',
    source_payload jsonb default '{}',category_id uuid,platform_product_id uuid,name jsonb,description jsonb,images jsonb,updated_at timestamptz default now()
  );
  create table public.local_dropship_platform_store_products(
    id uuid primary key default gen_random_uuid(),source_product_id uuid not null unique references public.local_dropship_products(id),
    product_id uuid not null unique references public.products(id),supplier_cost_snapshot numeric not null,sale_price_snapshot numeric not null,
    source_status text not null default 'active',created_at timestamptz default now(),updated_at timestamptz default now()
  );
  create table public.local_dropship_platform_store_variants(
    id uuid primary key default gen_random_uuid(),source_product_id uuid not null references public.local_dropship_products(id),
    product_variant_id uuid not null unique references public.product_variants(id),external_variant_id text not null,
    supplier_cost_snapshot numeric not null,sale_price_snapshot numeric not null,provider_available boolean not null default false,
    created_at timestamptz default now(),updated_at timestamptz default now(),unique(source_product_id,external_variant_id)
  );
  create table public.local_dropship_store_products(
    id uuid primary key default gen_random_uuid(),source_product_id uuid,vendor_id uuid,product_id uuid,markup_egp numeric default 0,
    supplier_cost_snapshot numeric,sale_price_snapshot numeric,source_status text default 'active'
  );
  create table public.local_dropship_store_product_variants(
    id uuid primary key default gen_random_uuid(),store_product_id uuid,product_variant_id uuid,external_variant_id text,
    supplier_cost_snapshot numeric,sale_price_snapshot numeric,provider_available boolean default false
  );
  create table public.local_dropship_orders(
    id uuid primary key default gen_random_uuid(),order_id uuid not null references public.orders(id),vendor_id uuid references public.vendors(id),local_store_id uuid,
    provider_id text not null references public.local_dropship_providers(id),idempotency_key text not null unique,external_order_id text,
    external_serial_number text,status text not null default 'awaiting_dispatch',shipping_governorate_id text,shipping_city_id text,
    provider_total numeric,provider_commission numeric,supplier_cost_total numeric not null default 0,customer_sales_total numeric not null default 0,
    platform_commission numeric,attempt_count integer not null default 0,last_error_code text,response_metadata jsonb not null default '{}',
    accepted_at timestamptz,created_at timestamptz default now(),updated_at timestamptz default now(),tracking_number text,tracking_url text,
    unique(order_id,provider_id)
  );
  create table public.local_dropship_order_items(
    id uuid primary key default gen_random_uuid(),supplier_order_id uuid not null references public.local_dropship_orders(id) on delete cascade,
    order_item_id uuid not null unique references public.order_items(id),source_product_id uuid not null references public.local_dropship_products(id),
    external_product_id text not null,external_variant_id text,quantity integer not null,supplier_unit_cost numeric not null,customer_unit_price numeric not null
  );
  create table public.local_dropship_settlements(
    id uuid primary key default gen_random_uuid(),supplier_order_id uuid not null references public.local_dropship_orders(id),
    vendor_id uuid references public.vendors(id),local_store_id uuid,settlement_type text not null,amount numeric not null,currency text not null,
    reference text,note text not null,idempotency_key text not null unique,recorded_by uuid,effective_at timestamptz default now(),created_at timestamptz default now()
  );
  create table public.driver_profiles(
    user_id uuid primary key,driver_type text,work_areas text[] default '{}',availability_status text default 'available',last_seen_at timestamptz default now()
  );
  create table public.driver_delivery_offers(
    id uuid primary key default gen_random_uuid(),order_id uuid,driver_id uuid,status text default 'offered',expires_at timestamptz,offered_at timestamptz default now(),
    offer_number integer,responded_at timestamptz,response_note text
  );
  create table public.platform_delivery_dispatches(
    order_id uuid primary key,status text,attempt_count integer default 0,current_offer_id uuid,updated_at timestamptz default now()
  );
  create table public.delivery_assignment_events(
    id uuid primary key default gen_random_uuid(),order_id uuid,delivery_driver_type text,event_type text,platform_driver_id uuid,actor_id uuid,metadata jsonb
  );
  create table public.driver_assignment_history(
    id uuid primary key default gen_random_uuid(),order_id uuid,previous_driver_id uuid,new_driver_id uuid,actor_id uuid,assignment_version integer
  );
  create table public.notifications(
    id uuid primary key default gen_random_uuid(),user_id uuid,vendor_id uuid,order_id uuid,title jsonb,body jsonb,category text,
    recipient_role public.user_role,required_permission text,dedupe_key text,data jsonb
  );
  create unique index notifications_user_dedupe_unique on public.notifications(user_id,dedupe_key) where dedupe_key is not null;
  create table public.audit_logs(
    id uuid primary key default gen_random_uuid(),actor_id uuid,action text,entity_type text,entity_id uuid,metadata jsonb
  );
  create table public.delivery_zones(
    id uuid primary key,fee numeric,min_order_amount numeric,free_shipping_minimum numeric,vendor_id uuid,
    is_active boolean default true,polygon jsonb,name text,max_orders_per_day integer
  );
  create table public.app_settings(key text primary key,value jsonb);
  create table public.coupon_usages(
    id uuid primary key default gen_random_uuid(),coupon_id uuid,user_id uuid,parent_order_id uuid,vendor_id uuid,discount_amount numeric
  );
  alter table public.parent_orders add column coupon_codes jsonb default '[]';
  alter table public.parent_orders add column idempotency_key text;
  alter table public.parent_orders add column idempotency_fingerprint text;
  create unique index parent_orders_customer_idempotency_unique
    on public.parent_orders(customer_id,idempotency_key) where idempotency_key is not null;

  create function public.enforce_product_vendor_category() returns trigger language plpgsql as $$ begin return new; end $$;
  create trigger products_category_guard before insert or update of catalog_scope,vendor_id,local_store_id,category_id,vendor_product_category_id
    on public.products for each row execute function public.enforce_product_vendor_category();
  create function public.snapshot_vendor_delivery_driver_mode() returns trigger language plpgsql as $$ begin return new; end $$;
  create trigger orders_snapshot_delivery_driver_mode before insert on public.orders for each row execute function public.snapshot_vendor_delivery_driver_mode();
  create function public.require_open_vendor_for_order() returns trigger language plpgsql as $$ begin return new; end $$;
  create trigger trg_require_open_vendor_for_order before insert on public.orders for each row execute function public.require_open_vendor_for_order();

  alter table public.local_category_stores enable row level security;
  alter table public.products enable row level security;
  alter table public.carts enable row level security;
  alter table public.cart_items enable row level security;
  alter table public.orders enable row level security;
  alter table public.local_dropship_orders enable row level security;
  alter table public.local_dropship_settlements enable row level security;
`);

await database.exec(mappingVisibilityMigration);
const mappingPolicy = await database.query(`
  select c.relrowsecurity as rls,
    has_table_privilege('authenticated','public.local_dropship_platform_store_products','select') as authenticated_select,
    has_table_privilege('anon','public.local_dropship_platform_store_products','select') as anonymous_select,
    exists(select 1 from pg_policies where schemaname='public'
      and tablename='local_dropship_platform_store_products'
      and policyname='local_dropship_platform_store_products_admin_read'
      and cmd='SELECT' and 'authenticated'=any(roles)
      and qual ilike '%has_staff_permission%') as admin_policy
  from pg_class c where c.oid='public.local_dropship_platform_store_products'::regclass
`);
assert.deepEqual(mappingPolicy.rows[0], {
  rls: true,
  authenticated_select: true,
  anonymous_select: false,
  admin_policy: true,
});

for (const [label, definition] of [
  ["remote checkout function fixture", checkoutFunction],
  ["remote platform dispatch fixture", dispatchFunction],
  ["remote manual driver assignment fixture", assignFunction],
  ["remote driver offer fixture", offerFunction],
  ["remote local publish fixture", publishFunction],
  ["production driver mode trigger", snapshotFunction],
  ["production supplier enqueue function", enqueueFunction],
  ["production root category resolver", rootCategoryFunction],
  ["production local store helper", ensureLocalStoreFunction],
  ["production supplier category RPC", assignLocalCategoryFunction],
  ["production product category guard", productCategoryGuardFunction],
]) {
  try {
    await database.exec(definition);
  } catch (error) {
    console.error(label, error.code, error.message);
    if (error.where) console.error("WHERE:", error.where);
    if (error.internalQuery) console.error("INTERNAL:", error.internalQuery.slice(0, 600));
    await database.close();
    process.exitCode = 1;
  }
}
await database.exec(`
  create function public.get_admin_payments_page(text,integer,integer) returns jsonb language sql as $$
    select coalesce((select jsonb_agg(to_jsonb(result_rows)) from (
      select p.id,p.order_id,o.order_number,o.status::text as order_status,o.fulfillment_type,
        p.status as payment_status from public.payments p join public.orders o on o.id=p.order_id
    ) result_rows),'[]'::jsonb)
  $$;
  create function public.add_catalog_product_to_cart(p_product_id uuid,p_variant_id uuid,p_quantity integer)
  returns uuid language plpgsql security definer set search_path='' as $$
  declare v_product public.products%rowtype; v_cart uuid;
  begin
    if p_quantity<1 or p_quantity>99 then raise exception 'Invalid quantity'; end if;
    select * into v_product from public.products where id=p_product_id;
    if not found then raise exception 'Product not found'; end if;
    select id into v_cart from public.carts where user_id=auth.uid()
      and vendor_id is not distinct from v_product.vendor_id
      and local_store_id is not distinct from v_product.local_store_id limit 1;
    if v_cart is null then
      insert into public.carts(user_id,vendor_id,local_store_id)
        values(auth.uid(),v_product.vendor_id,v_product.local_store_id) returning id into v_cart;
    end if;
    insert into public.cart_items(cart_id,product_id,variant_id,quantity,unit_price)
      values(v_cart,p_product_id,p_variant_id,p_quantity,coalesce(v_product.discount_price,v_product.price));
    return v_cart;
  end;
  $$;
  create function public.validate_cart_item_inventory() returns trigger language plpgsql as $$
  declare v_price numeric; v_stock integer; v_available boolean;
  begin
    select coalesce(p.discount_price,p.price),p.stock_quantity,p.is_available
      into v_price,v_stock,v_available from public.products p where p.id=new.product_id;
    if not found or not v_available then raise exception 'Product is unavailable'; end if;
    if new.quantity<1 or new.quantity>99 then raise exception 'Invalid quantity'; end if;
    if new.quantity>v_stock then raise exception 'Insufficient stock'; end if;
    new.unit_price:=v_price;
    return new;
  end;
  $$;
  create trigger cart_items_inventory_guard before insert or update of cart_id,product_id,quantity,variant_id,unit_price
    on public.cart_items for each row execute function public.validate_cart_item_inventory();
  create function public.enqueue_local_dropship_order_item() returns trigger language plpgsql as $$
  begin perform public.enqueue_local_dropship_order_item_row(new); return new; end;
  $$;
  create trigger local_dropship_order_item_enqueue after insert on public.order_items
    for each row execute function public.enqueue_local_dropship_order_item();
`);

await database.exec(`
  insert into public.profiles(id) values ('00000000-0000-0000-0000-000000000001');
  insert into public.addresses(id,user_id,city)
    values('00000000-0000-0000-0000-000000000701','00000000-0000-0000-0000-000000000001','Cairo');
  insert into public.app_settings(key,value) values('payments.instapay.enabled','true');
  insert into public.categories(id,name,slug,is_active,parent_id) values
    ('00000000-0000-0000-0000-000000000101','{"ar":"أجهزة","en":"Devices"}','devices',true,null),
    ('00000000-0000-0000-0000-000000000102','{"ar":"منزل","en":"Home"}','home',true,null);
  insert into public.local_category_stores(id,category_id,store_slug,status) values
    ('00000000-0000-0000-0000-000000000201',null,'local-products','active'),
    ('00000000-0000-0000-0000-000000000202','00000000-0000-0000-0000-000000000102','local-home-legacy','paused');
  insert into public.local_dropship_providers(id,display_name,integration_status,customer_cod_supported)
    values('fixture','Fixture Supplier','connected',true);
  insert into public.products(id,catalog_scope,local_store_id,category_id,stock_quantity,price,is_available,name)
    values('00000000-0000-0000-0000-000000000301','local','00000000-0000-0000-0000-000000000201','00000000-0000-0000-0000-000000000101',10,100,true,'{"ar":"محلي","en":"Local"}');
  insert into public.local_dropship_products(id,provider_id,external_product_id,source_status,provider_available,
      supplier_cost_egp,manual_stock_quantity,platform_product_id,name,description,images,variants)
    values('00000000-0000-0000-0000-000000000401','fixture','fixture-local-1','published',true,50,10,
      '00000000-0000-0000-0000-000000000301','{"ar":"محلي","en":"Local"}','{}','[]','[]');
  insert into public.local_dropship_platform_store_products(source_product_id,product_id,supplier_cost_snapshot,sale_price_snapshot,source_status)
    values('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000301',50,100,'active');
`);

await database.exec(`
  create function public.create_parent_order_with_options_unkeyed(uuid,text,text)
  returns table(parent_order_id uuid,order_number text,total_amount numeric)
  language sql security definer set search_path='' as $$
    select * from public.create_parent_order_with_options_local($1,$2,$3)
  $$;
`);
await database.exec(idempotencyImplementation);
await database.exec(replayWrapperDefinition);

try {
  await database.exec(carrierMigration);
  await database.exec(categoryMigration);
  await database.exec(localCategoryStoreMigration);
} catch (error) {
  console.error("0153/0154/0155/0156 migration error:", error.code, error.message);
  if (error.where) console.error("WHERE:", error.where);
  if (error.internalQuery) console.error("INTERNAL:", error.internalQuery);
  await database.close();
  process.exitCode = 1;
}
if (process.exitCode) process.exit();

const trackingRpcSecurity = await database.query(`select p.prosecdef,
    coalesce(p.proconfig,'{}') @> array['search_path=""'] as empty_search_path,
    has_function_privilege('authenticated','public.get_my_local_supplier_order_tracking(uuid)','execute') as authenticated_execute,
    has_function_privilege('anon','public.get_my_local_supplier_order_tracking(uuid)','execute') as anon_execute,
    position('supplier_cost' in lower(pg_get_function_result(p.oid)))=0 as omits_supplier_cost
  from pg_proc p where p.oid='public.get_my_local_supplier_order_tracking(uuid)'::regprocedure`);
assert.equal(trackingRpcSecurity.rows[0].prosecdef, true);
assert.equal(trackingRpcSecurity.rows[0].empty_search_path, true);
assert.equal(trackingRpcSecurity.rows[0].authenticated_execute, true);
assert.equal(trackingRpcSecurity.rows[0].anon_execute, false);
assert.equal(trackingRpcSecurity.rows[0].omits_supplier_cost, true);

const storefront = await database.query(`
  select count(*) filter(where store_slug='local-products' and category_id is null and status='active') as canonical_active,
         count(*) filter(where store_slug<>'local-products' and status='active') as category_stores_active,
         (select id from public.local_category_stores where store_slug='local-products') as canonical_id,
         (select local_store_id from public.products where id='00000000-0000-0000-0000-000000000301') as product_store,
         (select category_id from public.products where id='00000000-0000-0000-0000-000000000301') as product_section,
         (select category_id from public.local_category_stores where id=(select local_store_id from public.products where id='00000000-0000-0000-0000-000000000301')) as store_section,
         public.is_local_platform_product_public('00000000-0000-0000-0000-000000000301') as customer_visible
  from public.local_category_stores
`);
assert.equal(Number(storefront.rows[0].canonical_active), 0);
assert.equal(Number(storefront.rows[0].category_stores_active), 1);
assert.notEqual(storefront.rows[0].product_store, storefront.rows[0].canonical_id);
assert.equal(storefront.rows[0].product_section, "00000000-0000-0000-0000-000000000101");
assert.equal(storefront.rows[0].store_section, storefront.rows[0].product_section);
assert.equal(storefront.rows[0].customer_visible, true);

const categoryAssignment = await database.query(`select public.set_local_dropship_product_category(
  '00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000102') as store_id`);
const assignedStore = await database.query(`select store_slug,name,category_id,status from public.local_category_stores
  where id='${categoryAssignment.rows[0].store_id}'`);
assert.equal(assignedStore.rows[0].category_id, "00000000-0000-0000-0000-000000000102");
assert.equal(assignedStore.rows[0].status, "active");
assert.equal(assignedStore.rows[0].name.ar, "منتجات محلية");
assert.notEqual(assignedStore.rows[0].store_slug, "local-products");
const reassignedProduct = await database.query(`select catalog_scope,vendor_id,local_store_id,category_id
  from public.products where id='00000000-0000-0000-0000-000000000301'`);
assert.equal(reassignedProduct.rows[0].catalog_scope, "local");
assert.equal(reassignedProduct.rows[0].vendor_id, null);
assert.equal(reassignedProduct.rows[0].local_store_id, categoryAssignment.rows[0].store_id);
assert.equal(reassignedProduct.rows[0].category_id, "00000000-0000-0000-0000-000000000102");
const pausedLegacyStore = await database.query(`select status from public.local_category_stores
  where id='00000000-0000-0000-0000-000000000202'`);
assert.equal(pausedLegacyStore.rows[0].status, "active");

const publishFunctionChecks = await database.query(`select
    position('ensure_local_category_store(v_category.id)' in pg_get_functiondef('public.publish_local_dropship_product(uuid,uuid)'::regprocedure))>0 as assigns_category_store,
    position('provider.integration_status=''connected''' in pg_get_functiondef('public.publish_local_dropship_product(uuid,uuid)'::regprocedure))>0 as checks_any_connected_provider`);
assert.equal(publishFunctionChecks.rows[0].assigns_category_store, true);
assert.equal(publishFunctionChecks.rows[0].checks_any_connected_provider, true);

const functionDefinition = await database.query(`
  select position('update public.cart_items item set unit_price=item.unit_price' in pg_get_functiondef(
      'public.create_parent_order_with_options_local(uuid,text,text)'::regprocedure))>0 as reprices_at_checkout,
    position('p.local_store_id is not distinct from v_vendor.local_store_id' in lower(pg_get_functiondef(
      'public.create_parent_order_with_options_local(uuid,text,text)'::regprocedure)))>0 as groups_by_owner
`);
assert.equal(functionDefinition.rows[0].reprices_at_checkout, true);
assert.equal(functionDefinition.rows[0].groups_by_owner, true);

await database.query(`select public.add_catalog_product_to_cart('00000000-0000-0000-0000-000000000301',null,1)`);
const cart = await database.query(`select cart.id,cart.local_store_id,item.quantity,item.unit_price
  from public.carts cart join public.cart_items item on item.cart_id=cart.id
  where cart.user_id='00000000-0000-0000-0000-000000000001'`);
assert.equal(cart.rows.length, 1);
assert.equal(cart.rows[0].local_store_id, categoryAssignment.rows[0].store_id);
assert.equal(Number(cart.rows[0].unit_price), 100);
await database.query(`update public.products set price=125 where id='00000000-0000-0000-0000-000000000301'`);
await database.query(`update public.cart_items set quantity=2 where cart_id='${cart.rows[0].id}'`);
const repriced = await database.query(`select unit_price,quantity from public.cart_items where cart_id='${cart.rows[0].id}'`);
assert.equal(Number(repriced.rows[0].unit_price), 125);
assert.equal(Number(repriced.rows[0].quantity), 2);

await database.exec(`
  insert into public.vendors(id,business_name,city,region,status,is_open,inventory_mode,delivery_driver_mode)
    values('00000000-0000-0000-0000-000000000501','Merchant','Cairo','Cairo','approved',true,'tracked','platform');
  insert into public.vendor_categories(vendor_id,category_id)
    values('00000000-0000-0000-0000-000000000501','00000000-0000-0000-0000-000000000101');
  insert into public.products(id,vendor_id,catalog_scope,category_id,stock_quantity,price,is_available,name)
    values('00000000-0000-0000-0000-000000000302','00000000-0000-0000-0000-000000000501','local',
      '00000000-0000-0000-0000-000000000101',10,75,true,'{"ar":"تاجر","en":"Merchant"}');
`);
await database.exec(`
  insert into public.products(id,vendor_id,catalog_scope,category_id,stock_quantity,price,is_available,name)
    values('00000000-0000-0000-0000-000000000303','00000000-0000-0000-0000-000000000501','local',
      '00000000-0000-0000-0000-000000000101',10,50,true,'{}');
  insert into public.local_dropship_store_products(
    source_product_id,vendor_id,product_id,supplier_cost_snapshot,sale_price_snapshot,source_status
  ) values('00000000-0000-0000-0000-000000000401','00000000-0000-0000-0000-000000000501',
    '00000000-0000-0000-0000-000000000303',30,50,'active');
`);
await database.query(`select public.add_catalog_product_to_cart('00000000-0000-0000-0000-000000000302',null,1)`);
await database.query(`select public.add_catalog_product_to_cart('00000000-0000-0000-0000-000000000303',null,1)`);
const cartOwners = await database.query(`select count(*) filter(where local_store_id is not null) as local_carts,
    count(*) filter(where vendor_id is not null) as merchant_carts from public.carts
  where user_id='00000000-0000-0000-0000-000000000001'`);
assert.equal(Number(cartOwners.rows[0].local_carts), 1);
assert.equal(Number(cartOwners.rows[0].merchant_carts), 1);

const order = await database.query(`insert into public.orders(
    id,order_number,customer_id,address_id,status,payment_method,payment_status,subtotal,total_amount,fulfillment_type,local_store_id
  ) values (
    '00000000-0000-0000-0000-000000000601','LOCAL-TEST-601','00000000-0000-0000-0000-000000000001',null,
    'pending','cash','pending',250,250,'local','${categoryAssignment.rows[0].store_id}'
  ) returning id,delivery_driver_type,fulfillment_type,local_store_id`);
assert.equal(order.rows[0].delivery_driver_type, "carrier");
assert.equal(order.rows[0].fulfillment_type, "local");
await database.query(`insert into public.order_items(order_id,product_id,quantity,unit_price,total_amount)
  values('${order.rows[0].id}','00000000-0000-0000-0000-000000000301',2,125,250)`);
const supplierOrders = await database.query(`select supplier_order.id,supplier_order.vendor_id,supplier_order.local_store_id,
    supplier_order.supplier_cost_total,supplier_order.customer_sales_total,
    (select count(*) from public.local_dropship_order_items item where item.supplier_order_id=supplier_order.id) as item_count
  from public.local_dropship_orders supplier_order where supplier_order.order_id='${order.rows[0].id}'`);
assert.equal(supplierOrders.rows.length, 1);
assert.equal(supplierOrders.rows[0].vendor_id, null);
assert.equal(supplierOrders.rows[0].local_store_id, categoryAssignment.rows[0].store_id);
assert.equal(Number(supplierOrders.rows[0].supplier_cost_total), 100);
assert.equal(Number(supplierOrders.rows[0].customer_sales_total), 250);
assert.equal(Number(supplierOrders.rows[0].item_count), 1);
await database.query(`select public.enqueue_local_dropship_order_item_row(item)
  from public.order_items item where item.order_id='${order.rows[0].id}'`);
const retryCount = await database.query(`select count(*) as supplier_orders,
    (select count(*) from public.local_dropship_order_items) as supplier_items
  from public.local_dropship_orders where order_id='${order.rows[0].id}'`);
assert.equal(Number(retryCount.rows[0].supplier_orders), 1);
assert.equal(Number(retryCount.rows[0].supplier_items), 1);
await database.query(`insert into public.local_dropship_settlements(
    supplier_order_id,vendor_id,local_store_id,settlement_type,amount,currency,note,idempotency_key
  ) values('${supplierOrders.rows[0].id}',null,'${categoryAssignment.rows[0].store_id}','supplier_paid',100,'EGP','fixture settlement','local-settle-601')`);

const operationKey = await database.query(`select md5(
    '00000000-0000-0000-0000-000000000001:' || coalesce(string_agg(
      cart.id::text || '/' || item.id::text || '/' || coalesce(item.variant_id::text,'') || '/' || item.quantity::text || '/' || coalesce(cart.coupon_id::text,''),
      '|' order by cart.id,item.id),'empty')) as key
  from public.carts cart join public.cart_items item on item.cart_id=cart.id
  where cart.user_id='00000000-0000-0000-0000-000000000001'`);
const checkout = await database.query(`select * from public.create_parent_order_with_options(
  '00000000-0000-0000-0000-000000000701','merchant plus platform local','instapay','${operationKey.rows[0].key}')`);
const replayedCheckout = await database.query(`select * from public.create_parent_order_with_options(
  '00000000-0000-0000-0000-000000000701','merchant plus platform local','instapay','${operationKey.rows[0].key}')`);
assert.equal(checkout.rows.length, 1);
assert.equal(replayedCheckout.rows[0].parent_order_id, checkout.rows[0].parent_order_id);
assert.equal(Number(checkout.rows[0].total_amount), 375);
const replayDuplicateCount = await database.query(`select count(*) as count from public.parent_orders
  where idempotency_key='${operationKey.rows[0].key}'`);
assert.equal(Number(replayDuplicateCount.rows[0].count), 1);
const checkoutOrders = await database.query(`select id,vendor_id,local_store_id,fulfillment_type,delivery_driver_type
  from public.orders where parent_order_id='${checkout.rows[0].parent_order_id}'
  order by vendor_id nulls first,delivery_driver_type`);
assert.equal(checkoutOrders.rows.length, 3);
const platformLocalOrder = checkoutOrders.rows.find((row) => row.local_store_id === categoryAssignment.rows[0].store_id);
const merchantCarrierOrder = checkoutOrders.rows.find((row) => row.vendor_id === '00000000-0000-0000-0000-000000000501' && row.delivery_driver_type === "carrier");
const merchantDriverOrder = checkoutOrders.rows.find((row) => row.vendor_id === '00000000-0000-0000-0000-000000000501' && row.delivery_driver_type === "platform");
assert.ok(platformLocalOrder);
assert.equal(platformLocalOrder.vendor_id, null);
assert.equal(platformLocalOrder.delivery_driver_type, "carrier");
assert.ok(merchantCarrierOrder);
assert.equal(merchantCarrierOrder.local_store_id, null);
assert.ok(merchantDriverOrder);
assert.equal(merchantDriverOrder.local_store_id, null);
const merchantCarrierItems = await database.query(`select product_id from public.order_items where order_id='${merchantCarrierOrder.id}'`);
assert.deepEqual(merchantCarrierItems.rows.map((row) => row.product_id), ['00000000-0000-0000-0000-000000000303']);
const merchantDriverItems = await database.query(`select product_id from public.order_items where order_id='${merchantDriverOrder.id}'`);
assert.deepEqual(merchantDriverItems.rows.map((row) => row.product_id), ['00000000-0000-0000-0000-000000000302']);
await database.query(`update public.orders set payment_status='paid' where id='${merchantCarrierOrder.id}'`);
await database.query(`select public.enqueue_local_dropship_order_item_row(item)
  from public.order_items item where item.order_id='${merchantCarrierOrder.id}'`);
const merchantSupplierOrder = await database.query(`select vendor_id,local_store_id,provider_id,supplier_cost_total,customer_sales_total
  from public.local_dropship_orders where order_id='${merchantCarrierOrder.id}'`);
assert.equal(merchantSupplierOrder.rows.length, 1);
assert.equal(merchantSupplierOrder.rows[0].vendor_id, '00000000-0000-0000-0000-000000000501');
assert.equal(merchantSupplierOrder.rows[0].local_store_id, null);
assert.equal(Number(merchantSupplierOrder.rows[0].supplier_cost_total), 30);
assert.equal(Number(merchantSupplierOrder.rows[0].customer_sales_total), 50);
const customerTracking = await database.query(`select * from public.get_my_local_supplier_order_tracking('${merchantCarrierOrder.id}')`);
assert.equal(customerTracking.rows.length, 1);
assert.equal(customerTracking.rows[0].provider_name, "Fixture Supplier");
assert.equal(Object.hasOwn(customerTracking.rows[0], "supplier_cost_total"), false);
const remainingCartItems = await database.query(`select count(*) as count from public.cart_items`);
assert.equal(Number(remainingCartItems.rows[0].count), 0);
const stockAfterCheckout = await database.query(`select id,stock_quantity from public.products
  where id in ('00000000-0000-0000-0000-000000000301','00000000-0000-0000-0000-000000000302','00000000-0000-0000-0000-000000000303') order by id`);
assert.deepEqual(stockAfterCheckout.rows.map((row) => Number(row.stock_quantity)), [8, 9, 9]);
await database.query(`update public.orders set status='ready' where id='${merchantCarrierOrder.id}'`);
const merchantCarrierDispatch = await database.query(`select public.advance_platform_driver_dispatch('${merchantCarrierOrder.id}') as status`);
assert.equal(merchantCarrierDispatch.rows[0].status, "carrier_fulfilled");
const merchantCarrierOffers = await database.query(`select count(*) as count from public.driver_delivery_offers
  where order_id='${merchantCarrierOrder.id}'`);
assert.equal(Number(merchantCarrierOffers.rows[0].count), 0);

await database.query(`select public.add_catalog_product_to_cart('00000000-0000-0000-0000-000000000301',null,1)`);
await database.query(`update public.products set price=140 where id='00000000-0000-0000-0000-000000000301'`);
const localOnlyCheckout = await database.query(`select * from public.create_parent_order_with_options_local(
  '00000000-0000-0000-0000-000000000701','local only','instapay')`);
assert.equal(Number(localOnlyCheckout.rows[0].total_amount), 140);
const localOnlyOrder = await database.query(`select id,vendor_id,local_store_id,delivery_driver_type
  from public.orders where parent_order_id='${localOnlyCheckout.rows[0].parent_order_id}'`);
assert.equal(localOnlyOrder.rows.length, 1);
assert.equal(localOnlyOrder.rows[0].vendor_id, null);
assert.equal(localOnlyOrder.rows[0].local_store_id, categoryAssignment.rows[0].store_id);
assert.equal(localOnlyOrder.rows[0].delivery_driver_type, "carrier");
await database.query(`update public.orders set status='ready' where id='${localOnlyOrder.rows[0].id}'`);
const centralDispatchResult = await database.query(`select public.advance_platform_driver_dispatch('${localOnlyOrder.rows[0].id}') as status`);
assert.equal(centralDispatchResult.rows[0].status, "carrier_fulfilled");
const centralDriverOffers = await database.query(`select count(*) as count from public.driver_delivery_offers
  where order_id='${localOnlyOrder.rows[0].id}'`);
assert.equal(Number(centralDriverOffers.rows[0].count), 0);

await database.exec(`
  insert into public.coupons(id,vendor_id,code,discount_type,discount_value)
    values('00000000-0000-0000-0000-000000000801','00000000-0000-0000-0000-000000000501','SAVE20','percentage',20);
`);
await database.query(`select public.add_catalog_product_to_cart('00000000-0000-0000-0000-000000000302',null,1)`);
await database.query(`update public.carts set coupon_id='00000000-0000-0000-0000-000000000801'
  where user_id='00000000-0000-0000-0000-000000000001' and vendor_id='00000000-0000-0000-0000-000000000501'`);
const merchantOnlyCheckout = await database.query(`select * from public.create_parent_order_with_options_local(
  '00000000-0000-0000-0000-000000000701','merchant coupon','instapay')`);
assert.equal(Number(merchantOnlyCheckout.rows[0].total_amount), 60);
const merchantOnlyOrder = await database.query(`select id,vendor_id,local_store_id,discount_amount,delivery_driver_type
  from public.orders where parent_order_id='${merchantOnlyCheckout.rows[0].parent_order_id}'`);
assert.equal(merchantOnlyOrder.rows.length, 1);
assert.equal(merchantOnlyOrder.rows[0].vendor_id, '00000000-0000-0000-0000-000000000501');
assert.equal(merchantOnlyOrder.rows[0].local_store_id, null);
assert.equal(merchantOnlyOrder.rows[0].delivery_driver_type, "platform");
assert.equal(Number(merchantOnlyOrder.rows[0].discount_amount), 15);
await database.query(`update public.orders set status='ready' where id='${merchantOnlyOrder.rows[0].id}'`);
await database.exec(`
  insert into public.profiles(id,role,is_active)
    values('00000000-0000-0000-0000-000000000901','driver',true);
  insert into public.driver_profiles(user_id,driver_type,work_areas,availability_status,last_seen_at)
    values('00000000-0000-0000-0000-000000000901','platform',array['Cairo'],'available',now());
  create or replace function public.current_app_role() returns public.user_role language sql stable as $$
    select coalesce((select profile.role from public.profiles profile where profile.id=auth.uid()),'customer'::public.user_role)
  $$;
`);
const dispatchResult = await database.query(`select public.advance_platform_driver_dispatch('${merchantOnlyOrder.rows[0].id}') as status`);
assert.equal(dispatchResult.rows[0].status, "offered");
const driverOffer = await database.query(`select id,driver_id from public.driver_delivery_offers
  where order_id='${merchantOnlyOrder.rows[0].id}' and status='offered'`);
assert.equal(driverOffer.rows.length, 1);
assert.equal(driverOffer.rows[0].driver_id, '00000000-0000-0000-0000-000000000901');
await database.query(`select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000901',false)`);
const visibleOffer = await database.query(`select * from public.get_my_platform_driver_offers()`);
assert.equal(visibleOffer.rows.length, 1);
assert.equal(visibleOffer.rows[0].store_name, "Merchant");
assert.equal(Object.hasOwn(visibleOffer.rows[0], "supplier_cost_total"), false);
const acceptedOrder = await database.query(`select public.respond_to_platform_driver_offer('${driverOffer.rows[0].id}','accept') as order_id`);
assert.equal(acceptedOrder.rows[0].order_id, merchantOnlyOrder.rows[0].id);
const assignedDriver = await database.query(`select driver_id from public.orders where id='${merchantOnlyOrder.rows[0].id}'`);
assert.equal(assignedDriver.rows[0].driver_id, '00000000-0000-0000-0000-000000000901');
await assert.rejects(
  database.query(`select public.assign_order_driver('${merchantCarrierOrder.id}','00000000-0000-0000-0000-000000000901')`),
  /Order is not eligible for platform driver assignment/
);
const staleCarrierOffer = await database.query(`insert into public.driver_delivery_offers(order_id,driver_id,status,expires_at)
  values('${merchantCarrierOrder.id}','00000000-0000-0000-0000-000000000901','offered',now()+interval '1 minute') returning id`);
const driverOffersAfterStaleCarrierRow = await database.query(`select * from public.get_my_platform_driver_offers()`);
assert.equal(driverOffersAfterStaleCarrierRow.rows.length, 0);
await assert.rejects(
  database.query(`select public.respond_to_platform_driver_offer('${staleCarrierOffer.rows[0].id}','accept')`),
  /Only registered merchant store orders can be accepted by drivers/
);
await database.query(`select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000001',false)`);
const couponUses = await database.query(`select count(*) as count from public.coupon_usages where coupon_id='00000000-0000-0000-0000-000000000801'`);
assert.equal(Number(couponUses.rows[0].count), 1);

await database.query(`select public.add_catalog_product_to_cart('00000000-0000-0000-0000-000000000301',null,1)`);
await database.query(`update public.products set stock_quantity=0 where id='00000000-0000-0000-0000-000000000301'`);
await assert.rejects(
  database.query(`select * from public.create_parent_order_with_options_local(
    '00000000-0000-0000-0000-000000000701','failed stock guard','instapay')`),
  /Insufficient stock/
);
const failedCheckoutState = await database.query(`select
    (select count(*) from public.cart_items) as cart_items,
    (select count(*) from public.parent_orders) as parent_orders`);
assert.equal(Number(failedCheckoutState.rows[0].cart_items), 1);
assert.equal(Number(failedCheckoutState.rows[0].parent_orders), 3);
await database.query(`update public.products set stock_quantity=3 where id='00000000-0000-0000-0000-000000000301'`);
const retryLocalCheckout = await database.query(`select * from public.create_parent_order_with_options_local(
  '00000000-0000-0000-0000-000000000701','retry after stock restored','instapay')`);
assert.equal(Number(retryLocalCheckout.rows[0].total_amount), 140);
const retryOrderCount = await database.query(`select count(*) as count from public.orders
  where parent_order_id='${retryLocalCheckout.rows[0].parent_order_id}'`);
assert.equal(Number(retryOrderCount.rows[0].count), 1);

const constraints = await database.query(`
  select pg_get_constraintdef(oid) as definition from pg_constraint
  where conrelid='public.orders'::regclass and conname='orders_fulfillment_owner_check'
`);
assert.match(constraints.rows[0].definition, /local_store_id/);

console.log("0153-0156 production-schema PGlite execution: passed (admin-only supplier mapping visibility, category storefront create/reactivate, any-connected-provider publication guard, category-store checkout, supplier carrier split, merchant driver split, repricing, coupons, stock rollback/retry, idempotent replay, supplier queue and customer tracking)");
await database.close();
