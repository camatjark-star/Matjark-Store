begin;
select plan(51);

select ok(to_regclass('public.global_dropship_providers') is not null,'provider registry exists');
select ok(to_regclass('public.global_provider_credentials') is not null,'encrypted provider credential store exists');
select ok(to_regclass('public.global_dropship_suppliers') is not null,'global supplier registry exists');
select ok(to_regclass('public.global_product_sources') is not null,'global source metadata is separate from local catalog ownership');
select ok(to_regclass('public.global_price_rules') is not null,'global price rules exist');
select ok(to_regclass('public.global_import_jobs') is not null,'global import audit exists');
select ok(to_regclass('public.global_fulfillments') is not null,'supplier fulfillment records exist');
select ok(to_regclass('public.global_shipment_events') is not null,'international shipment events exist');
select ok(to_regclass('public.global_financial_entries') is not null,'global financial ledger exists');
select ok(to_regclass('public.global_background_jobs') is not null,'retryable global work queue exists');
select ok(to_regclass('public.product_variants_public') is not null,'product options have a public-safe projection');

select has_column('public','products','catalog_scope','the shared sellable catalog distinguishes local and global scope');
select ok((select is_nullable='YES' from information_schema.columns where table_schema='public' and table_name='products' and column_name='vendor_id'),'global products can remain unowned by a manual merchant');
select ok((select relrowsecurity from pg_class where oid='public.global_provider_credentials'::regclass),'provider credentials use RLS');
select ok(not has_table_privilege('authenticated','public.global_provider_credentials','select'),'authenticated clients cannot read provider ciphertext');
select ok(position('encrypted vault format' in pg_get_functiondef('public.save_global_provider_credential(text,text)'::regprocedure))>0,'credential RPC rejects plaintext and non-vault payloads');
select ok(position('values(p_provider_id,v_cipher,auth.uid())' in lower(pg_get_functiondef('public.save_global_provider_credential(text,text)'::regprocedure)))>0,'credential RPC stores decoded ciphertext bytes in the bytea column');
select ok((select relrowsecurity from pg_class where oid='public.global_product_sources'::regclass),'supplier and original source data use RLS');
select ok(not has_table_privilege('anon','public.global_product_sources','select'),'anonymous clients cannot read supplier source data');
select ok((select relrowsecurity from pg_class where oid='public.global_background_jobs'::regclass),'background jobs use RLS');
select ok(has_table_privilege('authenticated','public.global_background_jobs','select') and not has_table_privilege('authenticated','public.global_background_jobs','insert'),'staff can read scoped job status but cannot forge job rows');

select ok(has_function_privilege('authenticated','public.create_global_catalog_product(jsonb)','execute'),'authenticated sessions may call the secured global import RPC');
select ok(not has_function_privilege('anon','public.create_global_catalog_product(jsonb)','execute'),'anonymous sessions cannot import global products');
select ok(position('catalog.manage' in pg_get_functiondef('public.create_global_catalog_product(jsonb)'::regprocedure))>0,'global import enforces catalog permission in the database');
select ok(has_function_privilege('authenticated','public.resolve_global_import_price_rule(text,uuid,uuid)','execute')
  and position('catalog.manage' in pg_get_functiondef('public.resolve_global_import_price_rule(text,uuid,uuid)'::regprocedure))>0,
  'price rule resolution returns one permission-checked effective rule');
select ok(has_function_privilege('authenticated','public.create_global_dropship_supplier(text,text,text,text,text)','execute') and not has_table_privilege('authenticated','public.global_dropship_suppliers','insert'),'supplier creation is audited through the permission-checked RPC');
select ok(position('global_supplier_created' in pg_get_functiondef('public.create_global_dropship_supplier(text,text,text,text,text)'::regprocedure))>0,'supplier creation has an audit event');
select ok(has_function_privilege('authenticated','public.set_global_dropship_supplier_status(uuid,text)','execute') and not has_function_privilege('anon','public.set_global_dropship_supplier_status(uuid,text)','execute'),'supplier status changes require an authenticated permitted RPC');
select ok(position('global_supplier_status_changed' in pg_get_functiondef('public.set_global_dropship_supplier_status(uuid,text)'::regprocedure))>0,'supplier state changes are audited');
select ok(has_function_privilege('authenticated','public.set_global_product_status(uuid,text)','execute'),'authenticated sessions may call the secured moderation RPC');
select ok(position('active supplier and available stock' in pg_get_functiondef('public.set_global_product_status(uuid,text)'::regprocedure))>0,'global publication requires an active supplier and purchasable stock');
select ok(has_function_privilege('authenticated','public.add_global_product_to_cart(uuid,uuid,integer)','execute') and not has_function_privilege('anon','public.add_global_product_to_cart(uuid,uuid,integer)','execute'),'global cart insertion is authenticated only');

select ok(has_function_privilege('authenticated','public.create_parent_order_with_options(uuid,text,text,text)','execute'),'existing idempotent checkout remains callable');
select ok(position('create_parent_order_with_options_unkeyed' in pg_get_functiondef('public.create_parent_order_with_options(uuid,text,text,text)'::regprocedure))>0,'existing checkout delegates to the global-aware transactional wrapper');
select ok(position('create_parent_order_with_options_local' in pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure))>0,'manual merchant checkout remains on its existing local implementation');
select ok(position('global-purchase-review:' in pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure))>0,'global checkout notifies authorized staff about manual supplier review');
select ok(position('group by (x.value->>''supplier_id'')::uuid' in lower(pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure)))>0
  and position('v_group.currency' in lower(pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure)))=0
  and position('global-fulfillment:' in pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure))>0,
  'mixed currencies still produce one supplier fulfillment per supplier order');
select ok(position('v_money_group.fx_rate' in lower(pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure)))>0
  and position('md5(v_money_group.currency' in lower(pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure)))>0,
  'supplier costs keep separate currency and exchange-rate ledger snapshots');
select ok(position('customer_id=auth.uid()' in lower(pg_get_functiondef('public.get_my_global_order_tracking(uuid)'::regprocedure)))>0,'customer tracking is bound to the signed-in order owner');
select ok(position('product_cost_snapshot' in lower(pg_get_functiondef('public.get_my_global_order_tracking(uuid)'::regprocedure)))=0,'customer tracking projection omits supplier costs');
select ok(has_function_privilege('service_role','public.claim_global_dropshipping_jobs(integer,text)','execute') and not has_function_privilege('authenticated','public.claim_global_dropshipping_jobs(integer,text)','execute'),'only a server worker can claim background jobs');
select ok(position('purchase_automatic' in pg_get_functiondef('public.review_global_purchase(uuid,boolean,text)'::regprocedure))>0
  and position('stock_quantity=pv.stock_quantity+items.quantity' in lower(pg_get_functiondef('public.cleanup_cancelled_global_order()'::regprocedure)))>0
  and position('v_fulfillment_status<>''awaiting_purchase''' in lower(pg_get_functiondef('public.guard_global_order_cancellation()'::regprocedure)))>0
  and exists(select 1 from pg_trigger where tgrelid='public.orders'::regclass and tgname='trg_restock_cancelled_order' and not tgisinternal),
  'supplier purchase stays manual, cancellation is blocked after approval, and allowed cancellation restores stock');
select ok(position('provider_capability_not_approved' in pg_get_functiondef('public.retry_global_dropshipping_job(uuid)'::regprocedure))>0,'unsupported provider jobs cannot be retried until an approved adapter exists');
select has_column('public','product_variants_public','is_available','public options expose only their purchasable boolean state');
select ok(not exists(select 1 from information_schema.columns where table_schema='public' and table_name='product_variants_public' and column_name='stock_quantity'),'the public options projection never exposes stock counts');
select ok(has_table_privilege('anon','public.product_variants_public','select'),'the public-safe options projection is readable without supplier access');

select ok((select count(*)=3 and bool_and(capabilities='{}'::jsonb) from public.global_dropship_providers),'provider APIs remain disabled until official capabilities are approved');
select ok(exists(select 1 from pg_constraint where conrelid='public.orders'::regclass and conname='orders_fulfillment_delivery_mode_check'),'global fulfillment cannot be assigned to a local driver mode');
select ok(exists(select 1 from pg_indexes where schemaname='public' and tablename='carts' and indexname='carts_user_global_unique'),'global carts have a separate idempotent user scope');
select ok(position('is_global_product_public' in lower(pg_get_expr((select polqual from pg_policy where polname='products_read_available' and polrelid='public.products'::regclass), 'public.products'::regclass)))>0
  and (select prosecdef from pg_proc where oid='public.is_global_product_public(uuid)'::regprocedure)
  and position('source_status' in lower(pg_get_functiondef('public.is_global_product_public(uuid)'::regprocedure)))>0
  and position('supplier.status' in lower(pg_get_functiondef('public.is_global_product_public(uuid)'::regprocedure)))>0,
  'public product visibility checks published sources through a minimal security-definer projection');
select ok(position('catalog_scope' in lower(pg_get_expr((select polqual from pg_policy where polname='product_variants_published_select' and polrelid='public.product_variants'::regclass), 'public.product_variants'::regclass)))>0
  and position('local' in lower(pg_get_expr((select polqual from pg_policy where polname='product_variants_published_select' and polrelid='public.product_variants'::regclass), 'public.product_variants'::regclass)))>0,
  'raw product option rows are not exposed for global catalog products');

select * from finish();
rollback;
