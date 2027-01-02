import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const migration = await readFile(
  new URL("../../supabase/diagnostics/proposed-not-active/control/0158_global_stock_variant_eta_reconciliation.sql", import.meta.url),
  "utf8",
);

await database.exec(`
  create table public.products(
    id uuid primary key,
    catalog_scope text,
    stock_quantity integer not null default 0,
    global_eta_days_min integer,
    global_eta_days_max integer,
    updated_at timestamptz default now()
  );
  create table public.product_variants(
    id uuid primary key default gen_random_uuid(),
    product_id uuid not null,
    stock_quantity integer not null default 0,
    is_available boolean not null default true
  );
  create table public.global_product_sources(
    product_id uuid primary key,
    synced_stock integer not null default 0,
    updated_at timestamptz default now()
  );
  insert into public.products(id,catalog_scope,stock_quantity)
  values
    ('00000000-0000-0000-0000-000000000081','global',0),
    ('00000000-0000-0000-0000-000000000082','global',12);
  insert into public.product_variants(product_id,stock_quantity,is_available)
  values
    ('00000000-0000-0000-0000-000000000081',4,true),
    ('00000000-0000-0000-0000-000000000081',7,true),
    ('00000000-0000-0000-0000-000000000082',0,false);
  insert into public.global_product_sources(product_id,synced_stock)
  values
    ('00000000-0000-0000-0000-000000000081',0),
    ('00000000-0000-0000-0000-000000000082',12);
`);

await database.exec(migration);

let result = await database.query(`
  select
    (select stock_quantity from public.products where id='00000000-0000-0000-0000-000000000081') as stock_after_reconcile,
    (select synced_stock from public.global_product_sources where product_id='00000000-0000-0000-0000-000000000081') as synced_after_reconcile,
    (select global_eta_days_min from public.products where id='00000000-0000-0000-0000-000000000081') as eta_min,
    (select global_eta_days_max from public.products where id='00000000-0000-0000-0000-000000000081') as eta_max
`);
assert.equal(Number(result.rows[0].stock_after_reconcile), 11);
assert.equal(Number(result.rows[0].synced_after_reconcile), 11);
assert.equal(Number(result.rows[0].eta_min), 7);
assert.equal(Number(result.rows[0].eta_max), 30);

await database.exec(`
  update public.product_variants
  set stock_quantity=15
  where product_id='00000000-0000-0000-0000-000000000081'
    and stock_quantity=4;
`);
result = await database.query(`
  select
    (select stock_quantity from public.products where id='00000000-0000-0000-0000-000000000081') as stock_after_update,
    (select synced_stock from public.global_product_sources where product_id='00000000-0000-0000-0000-000000000081') as synced_after_update
`);
assert.equal(Number(result.rows[0].stock_after_update), 22);
assert.equal(Number(result.rows[0].synced_after_update), 22);

console.log("0158 PGlite execution: passed (variant stock reconciliation, source sync, ETA defaults, trigger updates)");
await database.close();
