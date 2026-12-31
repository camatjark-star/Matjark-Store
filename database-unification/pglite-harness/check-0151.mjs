import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

const database = new PGlite();
const migration = await readFile(new URL("../../Matjark-Control/supabase/migrations/0151_restore_global_product_presentation_dependency.sql", import.meta.url), "utf8");

await database.exec(`
  create role anon;
  create role authenticated;
  create role service_role;
  create schema auth;
  create type public.user_role as enum ('super_admin','admin');
  create function auth.uid() returns uuid language sql stable as $$ select '00000000-0000-0000-0000-000000000001'::uuid $$;
  create function public.is_active_account() returns boolean language sql stable as $$ select true $$;
  create function public.current_app_role() returns public.user_role language sql stable as $$ select 'super_admin'::public.user_role $$;
  create function public.has_staff_permission(text) returns boolean language sql stable as $$ select true $$;

  create table public.categories(id uuid primary key,is_active boolean not null);
  create table public.products(
    id uuid primary key,catalog_scope text not null,name jsonb,description jsonb,category_id uuid,images jsonb,
    price numeric,discount_price numeric,global_eta_days_min integer,global_eta_days_max integer,
    global_return_policy jsonb,updated_at timestamptz default now()
  );
  create table public.global_product_sources(
    product_id uuid primary key,supplier_currency text,supplier_cost numeric,international_shipping_cost numeric,
    fx_rate numeric,landed_cost_snapshot numeric,sale_price_snapshot numeric,allow_loss boolean default false,localized_payload jsonb default '{}',
    translation_status text,translation_error_code text,translation_updated_at timestamptz,updated_at timestamptz default now()
  );
  create table public.product_variants(id uuid primary key,product_id uuid not null,name jsonb);
  create table public.global_product_images(
    product_id uuid not null,source_url text not null,stored_url text,sort_order integer,is_primary boolean,
    deleted_at timestamptz,unique(product_id,source_url)
  );
  create table public.global_product_prices(
    product_id uuid,currency text,supplier_cost numeric,shipping_cost numeric,fx_rate numeric,landed_cost_egp numeric,
    sale_price_egp numeric,margin_percent numeric,pricing_snapshot jsonb
  );
  create table public.audit_logs(actor_id uuid,action text,entity_type text,entity_id uuid,metadata jsonb);
`);

await database.exec(migration);

const catalog = await database.query(`
  select to_regprocedure('public.update_global_product_presentation(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb)') is not null as base_exists,
         to_regprocedure('public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text)') is not null as localized_exists,
         has_function_privilege('anon','public.update_global_product_presentation(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb)','execute') as anon_can_call_base,
         has_function_privilege('authenticated','public.update_global_product_presentation(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb)','execute') as authenticated_can_call_base,
         has_function_privilege('authenticated','public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text)','execute') as authenticated_can_call_wrapper,
         (select prosecdef from pg_proc where oid='public.update_global_product_presentation(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb)'::regprocedure) as base_definer,
         (select proconfig from pg_proc where oid='public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text)'::regprocedure) as wrapper_config
`);
const state = catalog.rows[0];
assert.equal(state.base_exists, true);
assert.equal(state.localized_exists, true);
assert.equal(state.anon_can_call_base, false);
assert.equal(state.authenticated_can_call_base, true);
assert.equal(state.authenticated_can_call_wrapper, true);
assert.equal(state.base_definer, true);
assert.ok(state.wrapper_config.includes('search_path=""'));

await database.exec(`
  insert into public.categories values ('00000000-0000-0000-0000-000000000010',true);
  insert into public.products(id,catalog_scope,name,description,category_id,images,price,global_eta_days_min,global_eta_days_max)
    values ('00000000-0000-0000-0000-000000000011','global','{}','{}','00000000-0000-0000-0000-000000000010','[]',20,2,4);
  insert into public.global_product_sources(product_id,supplier_currency,supplier_cost,international_shipping_cost,fx_rate,landed_cost_snapshot)
    values ('00000000-0000-0000-0000-000000000011','USD',5,1,30,180);
  insert into public.product_variants values ('00000000-0000-0000-0000-000000000012','00000000-0000-0000-0000-000000000011','{}');
`);

const update = await database.query(`
  select public.update_global_product_presentation_with_localization(
    '00000000-0000-0000-0000-000000000011',
    '{"ar":"منتج اختباري","en":"Fixture product"}',
    '{"ar":"وصف","en":"Description"}',
    '00000000-0000-0000-0000-000000000010',
    '["https://example.supabase.co/storage/v1/object/public/product-media/test.webp"]',
    250, null, 2, 4, '{}',
    '[{"id":"00000000-0000-0000-0000-000000000012","name":{"ar":"لون","en":"Color"}}]',
    '{"en":{"title":"Fixture"}}', 'complete'
  ) as updated
`);
assert.equal(update.rows[0].updated, true);

console.log("0151 PGlite execution: passed (function signatures, ACL, SECURITY DEFINER/search_path, dependent RPC write path)");
await database.close();
