import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const migration = await readFile(
  new URL("../../supabase/diagnostics/proposed-not-active/control/0157_canonical_local_store_reconciliation.sql", import.meta.url),
  "utf8",
);

await database.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create table public.categories(id uuid primary key,parent_id uuid,is_active boolean not null);
  create table public.local_category_stores(
    id uuid primary key default gen_random_uuid(),
    category_id uuid unique references public.categories(id),
    store_slug text not null unique,
    name jsonb not null,
    description jsonb,
    status text not null default 'active',
    updated_at timestamptz default now()
  );
  alter table public.local_category_stores enable row level security;
  create table public.products(
    id uuid primary key,
    catalog_scope text,
    vendor_id uuid,
    local_store_id uuid,
    category_id uuid,
    admin_deleted_at timestamptz,
    is_available boolean default true,
    updated_at timestamptz default now()
  );
  create table public.carts(
    id uuid primary key,
    vendor_id uuid,
    local_store_id uuid,
    updated_at timestamptz default now()
  );
  create table public.orders(
    id uuid primary key,
    vendor_id uuid,
    local_store_id uuid,
    fulfillment_type text,
    updated_at timestamptz default now()
  );
  create table public.local_dropship_orders(
    id uuid primary key,
    vendor_id uuid,
    local_store_id uuid,
    updated_at timestamptz default now()
  );
  create table public.local_dropship_settlements(
    id uuid primary key,
    vendor_id uuid,
    local_store_id uuid
  );
  create table public.local_dropship_platform_store_products(
    product_id uuid,
    source_product_id uuid,
    source_status text
  );
  create table public.local_dropship_products(
    id uuid primary key,
    provider_id text,
    source_status text,
    provider_available boolean
  );
  create table public.local_dropship_providers(
    id text primary key,
    integration_status text
  );
`);

await database.exec(`
  insert into public.categories values
    ('00000000-0000-0000-0000-000000000010',null,true);
  insert into public.local_category_stores(id,category_id,store_slug,name,status)
  values
    ('00000000-0000-0000-0000-000000000020',null,'local-products','{"ar":"منتجات محلية","en":"Local Products"}','paused'),
    ('00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000010','local-category','{"ar":"قسم","en":"Section"}','active');
  insert into public.products(id,catalog_scope,vendor_id,local_store_id,category_id)
  values ('00000000-0000-0000-0000-000000000030','local',null,'00000000-0000-0000-0000-000000000021','00000000-0000-0000-0000-000000000010');
  insert into public.carts(id,vendor_id,local_store_id)
  values
    ('00000000-0000-0000-0000-000000000040',null,'00000000-0000-0000-0000-000000000021'),
    ('00000000-0000-0000-0000-000000000041',null,null);
  insert into public.orders(id,vendor_id,local_store_id,fulfillment_type)
  values
    ('00000000-0000-0000-0000-000000000050',null,'00000000-0000-0000-0000-000000000021','local'),
    ('00000000-0000-0000-0000-000000000051',null,null,'local');
  insert into public.local_dropship_orders(id,vendor_id,local_store_id)
  values
    ('00000000-0000-0000-0000-000000000060',null,'00000000-0000-0000-0000-000000000021'),
    ('00000000-0000-0000-0000-000000000061',null,null);
  insert into public.local_dropship_settlements(id,vendor_id,local_store_id)
  values
    ('00000000-0000-0000-0000-000000000070',null,'00000000-0000-0000-0000-000000000021'),
    ('00000000-0000-0000-0000-000000000071',null,null);
`);

await database.exec(migration);

const result = await database.query(`
  select
    (select store_slug from public.local_category_stores where id='00000000-0000-0000-0000-000000000020') as central_slug,
    (select status from public.local_category_stores where id='00000000-0000-0000-0000-000000000021') as category_status,
    (select local_store_id from public.products where id='00000000-0000-0000-0000-000000000030') as product_store,
    (select local_store_id from public.carts where id='00000000-0000-0000-0000-000000000040') as cart_store,
    (select local_store_id from public.carts where id='00000000-0000-0000-0000-000000000041') as null_cart_store,
    (select local_store_id from public.orders where id='00000000-0000-0000-0000-000000000050') as order_store,
    (select local_store_id from public.orders where id='00000000-0000-0000-0000-000000000051') as null_order_store,
    (select local_store_id from public.local_dropship_orders where id='00000000-0000-0000-0000-000000000060') as supplier_order_store,
    (select local_store_id from public.local_dropship_orders where id='00000000-0000-0000-0000-000000000061') as null_supplier_order_store,
    (select local_store_id from public.local_dropship_settlements where id='00000000-0000-0000-0000-000000000070') as settlement_store,
    (select local_store_id from public.local_dropship_settlements where id='00000000-0000-0000-0000-000000000071') as null_settlement_store,
    (select count(*) from public.local_category_stores where store_slug='local-products') as central_store_count,
    (select count(*) from public.local_category_stores where store_slug='local-products' and category_id is null and status='active') as active_central_store_count,
    (select count(*) from public.local_category_stores where id<> '00000000-0000-0000-0000-000000000020' and status='active') as other_active_store_count,
    has_function_privilege('anon','public.ensure_local_category_store(uuid)','execute') as anon_can_ensure_store,
    has_function_privilege('authenticated','public.ensure_local_category_store(uuid)','execute') as authenticated_can_ensure_store,
    has_function_privilege('anon','public.is_local_platform_product_public(uuid)','execute') as anon_can_read_visibility,
    has_function_privilege('authenticated','public.is_local_platform_product_public(uuid)','execute') as authenticated_can_read_visibility,
    (select count(*) from pg_policies where schemaname='public' and tablename='local_category_stores' and policyname='local_category_stores_public_select') as public_store_policy_count,
    (select public.ensure_local_category_store('00000000-0000-0000-0000-000000000010')) as ensured_store
`);
const row = result.rows[0];
assert.equal(row.central_slug, "local-products");
assert.equal(row.category_status, "paused");
assert.equal(String(row.product_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.cart_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.null_cart_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.order_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.null_order_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.supplier_order_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.null_supplier_order_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.settlement_store), "00000000-0000-0000-0000-000000000020");
assert.equal(String(row.null_settlement_store), "00000000-0000-0000-0000-000000000020");
assert.equal(Number(row.central_store_count), 1);
assert.equal(Number(row.active_central_store_count), 1);
assert.equal(Number(row.other_active_store_count), 0);
assert.equal(row.anon_can_ensure_store, false);
assert.equal(row.authenticated_can_ensure_store, true);
assert.equal(row.anon_can_read_visibility, true);
assert.equal(row.authenticated_can_read_visibility, true);
assert.equal(Number(row.public_store_policy_count), 1);
assert.equal(String(row.ensured_store), "00000000-0000-0000-0000-000000000020");

console.log("0157 PGlite execution: passed (canonical local-products store, category retention, owner reassignment, central ensure RPC)");
await database.close();
