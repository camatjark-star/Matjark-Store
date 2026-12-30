begin;
select plan(48);

select ok(to_regclass('public.local_dropship_providers') is not null,'local supplier registry exists separately from global providers');
select ok(to_regclass('public.local_dropship_credentials') is not null,'local supplier credentials table exists');
select ok((select relrowsecurity from pg_class where oid='public.local_dropship_credentials'::regclass),'local supplier credentials use RLS');
select ok(not has_table_privilege('authenticated','public.local_dropship_credentials','select') and not has_table_privilege('anon','public.local_dropship_credentials','select'),'authenticated and anonymous clients cannot read encrypted supplier credentials');
select ok(not has_table_privilege('authenticated','public.local_dropship_webhook_tokens','select') and not has_table_privilege('anon','public.local_dropship_webhook_tokens','select'),'webhook token hashes are service-role only');
select is((select count(*) from public.local_dropship_providers where id in ('safka','taager','angazny','msweq')),4::bigint,'four requested local providers are registered');
select is((select integration_status from public.local_dropship_providers where id='safka'),'needs_configuration','Safka is never seeded as connected');
select is((select integration_status from public.local_dropship_providers where id='taager'),'access_required','Taager waits for official API access');
select is((select integration_status from public.local_dropship_providers where id='angazny'),'access_required','Angazny waits for official API access');
select is((select integration_status from public.local_dropship_providers where id='msweq'),'access_required','Msweq waits for official API access');

select ok(to_regclass('public.local_dropship_products') is not null,'normalized local source product catalog exists');
select ok(to_regclass('public.local_dropship_store_products') is not null,'merchant source-to-store link exists');
select ok(to_regclass('public.local_dropship_store_product_variants') is not null,'supplier and store product option identities remain linked');
select ok(to_regclass('public.local_dropship_sync_runs') is not null,'supplier sync and connection tests are audited');
select ok(to_regclass('public.local_dropship_shipping_prices') is not null,'official Safka destination identifiers can be stored');
select ok(to_regclass('public.local_dropship_orders') is not null and to_regclass('public.local_dropship_order_items') is not null,'local provider orders and lines are recorded separately');
select ok(to_regclass('public.local_dropship_order_events') is not null,'supplier order status history exists');
select ok(to_regclass('public.local_dropship_settlements') is not null,'confirmed supplier settlement entries are append-only records');

select ok(has_function_privilege('authenticated','public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)','execute') and not has_function_privilege('anon','public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)','execute'),'only signed-in merchants can call the scoped store import RPC');
select ok(position('owner_id=v_actor' in pg_get_functiondef('public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)'::regprocedure))>0,'store import resolves the caller-owned approved merchant');
select ok(position('integration_status=''connected''' in pg_get_functiondef('public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)'::regprocedure))>0,'store import requires a verified provider connection');
select ok(position('supplier_cost_egp is null' in pg_get_functiondef('public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)'::regprocedure))>0,'store import rejects products with unreviewed supplier cost');
select ok(position('Tracked stores need a verified stock quantity' in pg_get_functiondef('public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid)'::regprocedure))>0,'tracked stores require a known stock quantity');
select ok(not has_table_privilege('authenticated','public.local_dropship_store_products','insert'),'merchant listings are created through the ownership-checked RPC');

select ok(exists(select 1 from pg_trigger where tgname='local_dropship_order_item_guard' and not tgisinternal),'checkout validates local supplier status before recording an order line');
select ok(exists(select 1 from pg_trigger where tgname='local_dropship_order_item_enqueue' and not tgisinternal),'local supplier orders are enqueued idempotently after checkout');
select ok(exists(select 1 from pg_indexes where schemaname='public' and tablename='local_dropship_orders' and indexdef ilike '%unique% (provider_id, external_order_id)%'),'one Safka order cannot be linked to multiple Matjark orders');
select ok(has_function_privilege('authenticated','public.claim_local_dropship_order(uuid,text,text,numeric,numeric)','execute') and not has_function_privilege('anon','public.claim_local_dropship_order(uuid,text,text,numeric,numeric)','execute'),'only authenticated order managers can claim dispatch');
select ok(position('external_order_id is not null' in lower(pg_get_functiondef('public.claim_local_dropship_order(uuid,text,text,numeric,numeric)'::regprocedure)))>0,'dispatch claim blocks already accepted provider orders');
select ok(position('manual_review' in pg_get_functiondef('public.fail_local_dropship_order_dispatch(uuid,text,boolean)'::regprocedure))>0,'uncertain provider replies become manual review and are not auto-retried');
select ok(has_function_privilege('authenticated','public.record_manual_local_dropship_acceptance(uuid,text,text)','execute') and not has_function_privilege('anon','public.record_manual_local_dropship_acceptance(uuid,text,text)','execute'),'manual provider acceptance confirmation is authenticated');
select ok(position('status=''manual_review''' in lower(pg_get_functiondef('public.record_manual_local_dropship_acceptance(uuid,text,text)'::regprocedure)))>0,'manual provider acceptance only resolves an uncertain dispatch');
select ok(not exists(select 1 from pg_policies where schemaname='public' and tablename='local_dropship_credentials' and ('anon'::name=any(roles) or 'public'::name=any(roles))),'supplier API ciphertext has no public RLS policy');
select ok(exists(select 1 from pg_policies where schemaname='public' and tablename='local_dropship_products' and policyname='local_dropship_products_vendor_read'),'merchants can read published local products under scoped RLS');

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values('00000000-0000-4000-8000-000000009960','authenticated','authenticated','local-dropship-vendor@example.test','test',now(),'{}'::jsonb,now(),now(),false,false);
alter table public.profiles disable trigger user;
insert into public.profiles(id,email,full_name,role,is_active)
values('00000000-0000-4000-8000-000000009960','local-dropship-vendor@example.test','Local Supplier Vendor','vendor',true)
on conflict(id) do update set role='vendor',is_active=true;
alter table public.profiles enable trigger user;
insert into public.vendors(id,owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,store_address,national_id_front_url,national_id_back_url,status,is_open)
values('00000000-0000-4000-8000-000000009961','00000000-0000-4000-8000-000000009960','Local Supplier Store','Local Supplier Vendor','010000009960','local-dropship-vendor@example.test','local-dropship-cr','local-dropship-tax','Test street','front','back','approved',true);
insert into public.categories(id,name,slug,is_active) values('00000000-0000-4000-8000-000000009964','{"ar":"اختبار محلي","en":"Local test"}'::jsonb,'local-dropship-test',true);
insert into public.vendor_categories(vendor_id,category_id) values('00000000-0000-4000-8000-000000009961','00000000-0000-4000-8000-000000009964');
update public.local_dropship_providers set integration_status='connected' where id='safka';
insert into public.local_dropship_products(provider_id,external_product_id,name,description,source_price,supplier_cost_egp,manual_stock_quantity,provider_available,variants,source_status,approved_by,approved_at)
values('safka','local-dropship-fixture-1','{"ar":"منتج مورد"}'::jsonb,'{}'::jsonb,55,40,5,true,
  '[{"_id":"local-dropship-property-1","key":"أزرق","sale_price":55,"supplier_cost_egp":45,"is_available":true,"stock_quantity":5}]'::jsonb,
  'published','00000000-0000-4000-8000-000000009960',now());
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009960',true);
create temporary table local_store_product_result(product_id uuid);
insert into local_store_product_result select public.add_local_dropship_product_to_store(
  (select id from public.local_dropship_products where external_product_id='local-dropship-fixture-1'),25,65,'00000000-0000-4000-8000-000000009964');
select ok(exists(select 1 from public.products p join local_store_product_result r on r.product_id=p.id where p.vendor_id='00000000-0000-4000-8000-000000009961' and p.price=65 and p.is_available),'merchant RPC creates a sellable store product with the merchant price');
select ok(exists(select 1 from public.products p join local_store_product_result r on r.product_id=p.id where p.category_id='00000000-0000-4000-8000-000000009964'),'merchant product is assigned to a category enabled for its store');
select ok(exists(select 1 from public.local_dropship_store_products s join local_store_product_result r on r.product_id=s.product_id where s.vendor_id='00000000-0000-4000-8000-000000009961' and s.supplier_cost_snapshot=40 and s.markup_egp=25),'store mapping keeps supplier cost and merchant margin snapshots');
select ok(exists(select 1 from public.local_dropship_store_product_variants m join public.product_variants v on v.id=m.product_variant_id join local_store_product_result r on r.product_id=v.product_id where m.external_variant_id='local-dropship-property-1' and m.supplier_cost_snapshot=45 and m.sale_price_snapshot=70 and v.price_delta=5 and m.provider_available),'merchant option keeps provider identity and its own cost and sale snapshots');
insert into public.orders(id,customer_id,vendor_id,order_number,status,payment_method,payment_status,total_amount)
values('00000000-0000-4000-8000-000000009962','00000000-0000-4000-8000-000000009960','00000000-0000-4000-8000-000000009961','MJ-LOCAL-DROPSHIP-1','pending','cash','pending',140);
select throws_ok($$insert into public.order_items(order_id,product_id,variant_id,product_name,quantity,unit_price,total_amount)
select '00000000-0000-4000-8000-000000009962',p.id,v.id,p.name,1,70,70 from local_store_product_result r join public.products p on p.id=r.product_id join public.product_variants v on v.product_id=p.id$$,
  '23514','Cash on delivery is not enabled for this local supplier','COD cannot be used before this supplier policy is verified');
update public.local_dropship_providers set customer_cod_supported=true,customer_cod_terms='Verified Safka cash collection terms',customer_cod_verified_by='00000000-0000-4000-8000-000000009960',customer_cod_verified_at=now() where id='safka';
insert into public.order_items(order_id,product_id,variant_id,product_name,quantity,unit_price,total_amount)
select '00000000-0000-4000-8000-000000009962',p.id,v.id,p.name,1,70,70 from local_store_product_result r join public.products p on p.id=r.product_id join public.product_variants v on v.product_id=p.id;
insert into public.order_items(order_id,product_id,variant_id,product_name,quantity,unit_price,total_amount)
select '00000000-0000-4000-8000-000000009962',p.id,v.id,p.name,1,70,70 from local_store_product_result r join public.products p on p.id=r.product_id join public.product_variants v on v.product_id=p.id;
select is((select count(*) from public.local_dropship_orders where order_id='00000000-0000-4000-8000-000000009962' and provider_id='safka'),1::bigint,'one Matjark order enqueues one provider order across repeated supplier lines');
select is((select count(*) from public.local_dropship_order_items i join public.local_dropship_orders o on o.id=i.supplier_order_id where o.order_id='00000000-0000-4000-8000-000000009962'),2::bigint,'supplier order retains both order line snapshots');
select is((select external_variant_id from public.local_dropship_order_items i join public.local_dropship_orders o on o.id=i.supplier_order_id where o.order_id='00000000-0000-4000-8000-000000009962' limit 1),'local-dropship-property-1','order snapshot maps the purchased option to the provider property id');
select is((select supplier_unit_cost from public.local_dropship_order_items i join public.local_dropship_orders o on o.id=i.supplier_order_id where o.order_id='00000000-0000-4000-8000-000000009962' limit 1),45::numeric,'order item uses the selected option supplier cost snapshot');
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at,is_sso_user,is_anonymous)
values('00000000-0000-4000-8000-000000009963','authenticated','authenticated','local-dropship-admin@example.test','test',now(),'{}'::jsonb,now(),now(),false,false);
alter table public.profiles disable trigger user;
insert into public.profiles(id,email,full_name,role,is_active)
values('00000000-0000-4000-8000-000000009963','local-dropship-admin@example.test','Local Supplier Admin','super_admin',true)
on conflict(id) do update set role='super_admin',is_active=true;
alter table public.profiles enable trigger user;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000009963',true);
create temporary table local_supplier_order_result(supplier_order_id uuid);
insert into local_supplier_order_result select id from public.local_dropship_orders where order_id='00000000-0000-4000-8000-000000009962' and provider_id='safka';
select public.claim_local_dropship_order((select supplier_order_id from local_supplier_order_result),'safka-governorate-id','safka-city-id',130,20);
select ok((select status='sending' and attempt_count=1 and shipping_governorate_id='safka-governorate-id' from public.local_dropship_orders where id=(select supplier_order_id from local_supplier_order_result)),'dispatch claim locks the supplier order and snapshots destination data');
select public.finish_local_dropship_order_dispatch((select supplier_order_id from local_supplier_order_result),'safka-external-order-1','SK-LOCAL-1','{"status":"pending","tracking_number":"TRACK-9","tracking_url":"https://track.example.test/TRACK-9"}'::jsonb);
select ok((select status='accepted' and external_order_id='safka-external-order-1' and external_serial_number='SK-LOCAL-1' and tracking_number='TRACK-9' from public.local_dropship_orders where id=(select supplier_order_id from local_supplier_order_result)),'accepted provider response and tracking are recorded once');
select throws_ok($$select public.claim_local_dropship_order((select supplier_order_id from local_supplier_order_result),'safka-governorate-id','safka-city-id',130,20)$$,'23505',null,'an accepted provider order cannot be resent');
select throws_ok($$insert into public.local_dropship_orders(order_id,vendor_id,provider_id,idempotency_key,status,external_order_id) values('00000000-0000-4000-8000-000000009962','00000000-0000-4000-8000-000000009961','safka','duplicate-provider-order','accepted','safka-external-order-1')$$,'23505',null,'provider external order identifiers remain unique');
insert into public.local_dropship_settlements(supplier_order_id,vendor_id,settlement_type,amount,idempotency_key,recorded_by)
select supplier_order_id,'00000000-0000-4000-8000-000000009961','supplier_paid',45,'local-settlement-append-only','00000000-0000-4000-8000-000000009963' from local_supplier_order_result;
select throws_ok($$update public.local_dropship_settlements set amount=44 where idempotency_key='local-settlement-append-only'$$,'55000','Local supplier settlement records are append-only','confirmed settlements cannot be rewritten');

select * from finish();
rollback;
