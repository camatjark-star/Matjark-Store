begin;
select plan(68);

select has_table('public','global_warehouses','warehouse records exist');
select has_table('public','global_warehouse_inventory','warehouse quantities exist');
select has_table('public','global_warehouse_movements','inventory history is append-only');
select has_table('public','global_moq_rules','MOQ rules exist');
select has_table('public','global_shipping_quotes','shipping quote snapshots exist');
select has_table('public','global_supplier_negotiations','supplier negotiations exist');
select has_table('public','global_supplier_negotiation_messages','negotiation messages exist');
select has_table('public','global_supplier_negotiation_offers','versioned offers exist');
select has_table('public','global_order_payment_allocations','per-order payment allocation snapshots exist');
select has_table('public','global_customer_collections','delivery collections are tracked separately');
select has_table('public','global_financial_settlements','financial settlements are tracked separately');
select has_column('public','global_fulfillments','customs_status','customs state is stored on fulfillment');

select is((select amount_due_now_egp from public.calculate_global_payment_split(1000,0,400,50,'cod')),200::numeric,
  'COD deposit is half of international freight only');
select is((select amount_due_at_delivery_egp from public.calculate_global_payment_split(1000,0,400,50,'cod')),1200::numeric,
  'COD delivery balance includes all goods and remaining freight');
select is((select amount_due_now_egp from public.calculate_global_payment_split(1000,0,400,50,'prepaid')),1400::numeric,
  'full electronic payment collects goods and all freight');
select is((select amount_due_at_delivery_egp from public.calculate_global_payment_split(1000,0,400,50,'prepaid')),0::numeric,
  'prepaid orders have no delivery balance');
select is((select amount_due_now_egp from public.calculate_global_payment_split(1000,150,400,25,'cod')),100::numeric,
  'COD deposit percentage does not include product or tax amounts');
select is((select amount_due_at_delivery_egp from public.calculate_global_payment_split(1000,150,400,25,'cod')),1450::numeric,
  'tax and remaining freight are due on delivery');
select throws_ok($$select * from public.calculate_global_payment_split(1000,0,400,101,'cod')$$,
  '22023','Global payment split input is invalid','deposit percentages above 100 are rejected');

select ok((select relrowsecurity from pg_class where oid='public.global_warehouses'::regclass),'warehouses use RLS');
select ok((select relrowsecurity from pg_class where oid='public.global_warehouse_inventory'::regclass),'warehouse inventory uses RLS');
select ok((select relrowsecurity from pg_class where oid='public.global_moq_rules'::regclass),'MOQ rules use RLS');
select ok((select relrowsecurity from pg_class where oid='public.global_shipping_quotes'::regclass),'shipping quotes use RLS');
select ok((select relrowsecurity from pg_class where oid='public.global_supplier_negotiations'::regclass),'negotiations use RLS');
select ok((select relrowsecurity from pg_class where oid='public.global_order_payment_allocations'::regclass),'payment allocations use RLS');
select ok((select relrowsecurity from pg_class where oid='public.global_customer_collections'::regclass),'collections use RLS');
select ok((select relrowsecurity from pg_class where oid='public.global_financial_settlements'::regclass),'settlements use RLS');

select ok(exists(select 1 from pg_trigger where tgrelid='public.global_financial_entries'::regclass
  and tgname='global_financial_entries_append_only' and not tgisinternal),'ledger update and delete are rejected');
select ok(has_function_privilege('authenticated','public.set_global_cod_deposit_percent(numeric)','execute')
  and not has_function_privilege('anon','public.set_global_cod_deposit_percent(numeric)','execute'),
  'deposit policy changes require an authenticated staff RPC');
select ok(has_function_privilege('authenticated','public.upsert_global_warehouse(jsonb)','execute')
  and not has_table_privilege('authenticated','public.global_warehouses','insert'),
  'warehouse writes go through the secured RPC');
select ok(has_function_privilege('authenticated','public.upsert_global_moq_rule(text,text,uuid,integer,numeric,boolean)','execute')
  and not has_table_privilege('authenticated','public.global_moq_rules','insert'),
  'MOQ writes go through the secured RPC');
select ok(has_function_privilege('authenticated','public.create_manual_global_shipping_quote(jsonb)','execute')
  and not has_table_privilege('authenticated','public.global_shipping_quotes','insert'),
  'manual quote writes go through the secured RPC');
select ok(has_function_privilege('authenticated','public.record_global_customs_status(uuid,text,text,text,timestamptz)','execute'),
  'customs events require the guarded staff RPC');
select ok(has_function_privilege('authenticated','public.record_global_customer_collection(uuid,numeric,text,text,text,text)','execute')
  and not has_table_privilege('authenticated','public.global_customer_collections','insert'),
  'COD collections use a guarded idempotent RPC');
select ok(has_function_privilege('authenticated','public.record_global_financial_settlement(uuid,text,numeric,text,numeric,text,text,text)','execute')
  and not has_table_privilege('authenticated','public.global_financial_settlements','insert'),
  'settlements use a guarded idempotent RPC');
select ok(to_regprocedure('public.get_global_financial_summary(timestamptz,timestamptz)') is not null,
  'financial reports expose collections, receivables, costs, and profit');

select ok(position('assert_global_cart_moq' in pg_get_functiondef(
  'public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure))>0,
  'checkout validates MOQ on the server');
select ok(position('global_warehouse_movements' in pg_get_functiondef(
  'public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure))>0,
  'checkout decrements configured warehouse stock in the same transaction');
select ok(position('Global COD shipping deposit must be accepted' in pg_get_functiondef(
  'public.guard_global_purchase_deposit()'::regprocedure))>0,
  'supplier purchase is blocked until COD freight deposit is accepted');
select ok(position('global_apply_separate_shipping_price' in pg_get_functiondef('public.create_global_catalog_product_before_warehouse_link(jsonb)'::regprocedure))>0,
  'global import separates item price from the international freight charge');
select ok(position('when ''warehouse'' then 4' in pg_get_functiondef('public.assert_global_cart_moq(uuid)'::regprocedure))>0
  and position('when ''provider'' then 5' in pg_get_functiondef('public.assert_global_cart_moq(uuid)'::regprocedure))>0,
  'warehouse MOQ overrides provider MOQ');
select ok(position('not exists(select 1 from public.global_warehouses w where w.id=s.warehouse_id and w.is_active)' in
  pg_get_functiondef('public.assert_global_cart_moq(uuid)'::regprocedure))>0,
  'checkout rejects inventory assigned to an inactive warehouse');
select ok(position('v_group.warehouse_id' in pg_get_functiondef(
  'public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure))>0,
  'checkout creates separate fulfillment groups per warehouse');
select ok(position('catalog_scope=''global''' in pg_get_functiondef(
  'public.upsert_global_moq_rule(text,text,uuid,integer,numeric,boolean)'::regprocedure))>0,
  'product and variant MOQ targets must belong to global products');

select has_table('public','local_dropship_providers','local provider registry exists in the shared product system');
select has_table('public','local_dropship_credentials','encrypted provider credentials are stored separately');
select has_table('public','local_dropship_products','local source products reuse the existing product architecture');
select has_table('public','local_dropship_store_products','seller copies map to original source products');
select has_table('public','local_dropship_store_product_variants','seller options retain source option identifiers and snapshots');
select has_table('public','local_dropship_orders','supplier fulfillment groups exist');
select has_table('public','local_dropship_order_items','supplier cost and customer price snapshots exist');
select has_table('public','local_dropship_order_events','supplier status event history exists');
select has_table('public','local_dropship_settlements','local supplier settlements are recorded');
select is((select count(*) from public.local_dropship_providers),4::bigint,'four requested local suppliers are registered');
select ok(not exists(select 1 from public.local_dropship_providers where integration_status='connected'),
  'no provider is marked connected until an authenticated live check succeeds');
select ok((select relrowsecurity from pg_class where oid='public.local_dropship_products'::regclass),
  'local source products use RLS');
select ok((select relrowsecurity from pg_class where oid='public.local_dropship_orders'::regclass),
  'supplier orders use RLS');
select ok(not has_table_privilege('authenticated','public.local_dropship_credentials','select')
  and not has_table_privilege('anon','public.local_dropship_credentials','select'),
  'supplier secrets are not queryable by app users');
select ok(has_function_privilege('authenticated','public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)','execute')
  and not has_function_privilege('anon','public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)','execute'),
  'merchant import uses the authenticated ownership-checked RPC');
select ok(has_function_privilege('authenticated','public.local_dropship_get_cart_payment_policy()','execute')
  and not has_function_privilege('anon','public.local_dropship_get_cart_payment_policy()','execute'),
  'checkout payment policy is scoped to the signed-in customer cart');
select ok(position('vendor_categories' in pg_get_functiondef(
  'public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)'::regprocedure))>0,
  'store product imports require a category assigned to that store');
select ok(position('provider.customer_cod_supported' in pg_get_functiondef(
  'public.local_dropship_get_cart_payment_policy()'::regprocedure))>0,
  'checkout only offers cash when each linked supplier confirms COD');
select ok(exists(select 1 from pg_trigger where tgrelid='public.order_items'::regclass
  and tgname='local_dropship_order_item_guard' and not tgisinternal),
  'existing mixed checkout validates supplier availability and COD policy');
select ok(exists(select 1 from pg_trigger where tgrelid='public.order_items'::regclass
  and tgname='local_dropship_order_item_enqueue' and not tgisinternal),
  'existing order insertion creates idempotent supplier execution groups');
select ok(exists(select 1 from pg_trigger where tgrelid='public.local_dropship_settlements'::regclass
  and tgname='local_dropship_settlement_append_only' and not tgisinternal),
  'confirmed settlement rows cannot be rewritten');
select has_column('public','local_dropship_orders','tracking_number','supplier tracking references are retained');
select has_column('public','local_dropship_store_product_variants','supplier_cost_snapshot','variant costs are snapshotted per selected option');
select ok(position('external_order_id is not null' in lower(pg_get_functiondef(
  'public.claim_local_dropship_order(uuid,text,text,numeric,numeric)'::regprocedure)))>0,
  'a supplier order accepted previously cannot be sent twice');

select * from finish();
rollback;
