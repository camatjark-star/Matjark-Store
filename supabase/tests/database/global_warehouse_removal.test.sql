begin;
select plan(12);

select ok(to_regclass('public.global_warehouses') is null
  and to_regclass('public.global_warehouse_inventory') is null
  and to_regclass('public.global_warehouse_inventory_events') is null
  and to_regclass('public.global_warehouse_movements') is null,
  'Matjark-managed global warehouse and inventory tables are removed');
select ok(to_regprocedure('public.save_global_warehouse(uuid,jsonb)') is null
  and to_regprocedure('public.upsert_global_warehouse(jsonb)') is null
  and to_regprocedure('public.set_global_product_warehouse(uuid,uuid)') is null,
  'global warehouse management RPCs are removed');
select ok(to_regprocedure('public.adjust_global_warehouse_inventory(uuid,uuid,uuid,integer,integer,text,text,text,text)') is null
  and to_regprocedure('public.adjust_global_warehouse_inventory(uuid,uuid,uuid,text,integer,numeric,text,text)') is null,
  'global warehouse inventory mutation RPCs are removed');
select ok(to_regclass('public.global_moq_rules') is not null
  and not exists(select 1 from public.global_moq_rules where scope='warehouse'),
  'non-warehouse MOQ rules remain and warehouse-scoped rules are removed');
select ok(to_regclass('public.products') is not null and to_regclass('public.global_product_sources') is not null,
  'global products and their source records remain');
select ok(to_regclass('public.global_import_jobs') is not null,
  'global product import history remains');
select ok(to_regprocedure('public.create_global_catalog_product(jsonb)') is not null
  and to_regprocedure('public.set_global_product_status(uuid,text)') is not null,
  'global product creation and review/publish RPCs remain');
select ok(to_regprocedure('public.assert_global_cart_moq(uuid)') is not null
  and to_regprocedure('public.assert_global_moq(jsonb)') is not null,
  'global MOQ and checkout validation remain available');
select ok(position('global_warehouse_inventory' in pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure))=0,
  'global checkout no longer reads or decrements Matjark warehouse stock');
select ok(position('global_warehouse_' in pg_get_functiondef('public.cleanup_cancelled_global_order()'::regprocedure))=0,
  'global order cancellation no longer reads or restores Matjark warehouse stock');
select ok(not exists(select 1 from public.global_product_sources where warehouse_id is not null),
  'internal warehouse assignments are cleared while source metadata remains');
select ok((select count(*)=4 from information_schema.columns where table_schema='public' and table_name='global_product_sources'
  and column_name in ('product_id','external_product_id','source_status','source_variants')),
  'imported product source identifiers, review status, and variants remain');

select * from finish();
rollback;
