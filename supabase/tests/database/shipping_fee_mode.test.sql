begin;
select plan(17);

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values
 ('96000000-0000-4000-8000-000000000001','authenticated','authenticated','shipping-fee-customer@example.test','test',now(),'{}',now(),now()),
 ('96000000-0000-4000-8000-000000000002','authenticated','authenticated','shipping-fee-merchant-a@example.test','test',now(),'{}',now(),now()),
 ('96000000-0000-4000-8000-000000000003','authenticated','authenticated','shipping-fee-merchant-b@example.test','test',now(),'{}',now(),now());
update public.profiles set role='vendor' where id in ('96000000-0000-4000-8000-000000000002','96000000-0000-4000-8000-000000000003');

insert into public.vendors(id,owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,store_address,national_id_front_url,national_id_back_url,status,is_open)
values
 ('96000000-0000-4000-8000-000000000011','96000000-0000-4000-8000-000000000002','Shipping Fee Store A','Merchant A','01000000000','shipping-fee-merchant-a@example.test','shipping-fee-cr-a','shipping-fee-tax-a','address','front','back','approved',true),
 ('96000000-0000-4000-8000-000000000012','96000000-0000-4000-8000-000000000003','Shipping Fee Store B','Merchant B','01000000001','shipping-fee-merchant-b@example.test','shipping-fee-cr-b','shipping-fee-tax-b','address','front','back','approved',true);
insert into public.products(id,vendor_id,name,price,tax_rate,stock_quantity,slug)
values
 ('96000000-0000-4000-8000-000000000021','96000000-0000-4000-8000-000000000011','{"ar":"اختبار توصيل أ"}',100,0,5,'shipping-fee-product-a'),
 ('96000000-0000-4000-8000-000000000022','96000000-0000-4000-8000-000000000012','{"ar":"اختبار توصيل ب"}',100,0,5,'shipping-fee-product-b');
insert into public.addresses(id,user_id,label,line1,city,is_default)
values('96000000-0000-4000-8000-000000000031','96000000-0000-4000-8000-000000000001','Home','Local test address','Test City',true);
insert into public.delivery_zones(id,vendor_id,name,fee,min_order_amount,free_shipping_minimum,eta_days_min,eta_days_max,max_orders_per_day,is_active,polygon)
values
 ('96000000-0000-4000-8000-000000000041',null,'Test City',15,0,null,1,2,0,true,'{"city":"Test City"}'),
 ('96000000-0000-4000-8000-000000000042','96000000-0000-4000-8000-000000000011','Test City',40,0,null,1,2,0,true,'{"city":"Test City"}'),
 ('96000000-0000-4000-8000-000000000043','96000000-0000-4000-8000-000000000012','Test City',50,0,null,2,3,0,true,'{"city":"Test City"}');
insert into public.app_settings(key,value) values
 ('payments.cash.enabled','true'::jsonb),
 ('shipping.enabled','true'::jsonb),
 ('shipping.default_fee','30'::jsonb),
 ('shipping.free_shipping_enabled','false'::jsonb),
 ('shipping.free_shipping_minimum','500'::jsonb),
 ('shipping.paid_by','"customer"'::jsonb),
 ('shipping.delivery_fee_mode','"single_per_order"'::jsonb),
 ('shipping.max_orders_per_day','0'::jsonb)
on conflict(key) do update set value=excluded.value;

set local role authenticated;
select set_config('request.jwt.claim.sub','96000000-0000-4000-8000-000000000001',true);
select is(public.get_public_checkout_details()->>'delivery_fee_mode','single_per_order','checkout settings expose the single-delivery default');
insert into public.carts(id,user_id,vendor_id) values
 ('96000000-0000-4000-8000-000000000051','96000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000011'),
 ('96000000-0000-4000-8000-000000000052','96000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000012');
insert into public.cart_items(id,cart_id,product_id,quantity,unit_price) values
 ('96000000-0000-4000-8000-000000000061','96000000-0000-4000-8000-000000000051','96000000-0000-4000-8000-000000000021',1,100),
 ('96000000-0000-4000-8000-000000000062','96000000-0000-4000-8000-000000000052','96000000-0000-4000-8000-000000000022',1,100);
select set_config('test.shipping.single_key',md5('96000000-0000-4000-8000-000000000001:'||string_agg(c.id::text||'/'||ci.id::text||'/'||coalesce(ci.variant_id::text,'')||'/'||ci.quantity::text||'/'||coalesce(c.coupon_id::text,''),'|' order by c.id,ci.id)),true)
from public.carts c join public.cart_items ci on ci.cart_id=c.id
where c.user_id='96000000-0000-4000-8000-000000000001';
select set_config('test.shipping.single_parent',parent_order_id::text,true)
from public.create_parent_order_with_options('96000000-0000-4000-8000-000000000031',null,'cash',current_setting('test.shipping.single_key'));
select set_config('test.shipping.single_replay',parent_order_id::text,true)
from public.create_parent_order_with_options('96000000-0000-4000-8000-000000000031',null,'cash',current_setting('test.shipping.single_key'));
select is(current_setting('test.shipping.single_replay')::uuid,current_setting('test.shipping.single_parent')::uuid,'replaying one checkout key returns the original parent order');
select throws_ok($$select * from public.create_parent_order_with_options('96000000-0000-4000-8000-000000000031','changed checkout notes','cash',current_setting('test.shipping.single_key'))$$,'22023',null,'reusing one checkout key with changed order details is rejected');
select is((select count(*)::integer from public.parent_orders where customer_id='96000000-0000-4000-8000-000000000001' and idempotency_key=current_setting('test.shipping.single_key')),1,'a repeated checkout key creates exactly one parent order');
select is((select count(*)::integer from public.orders where parent_order_id=current_setting('test.shipping.single_parent')::uuid),2,'a repeated checkout key does not create another set of child orders');
select is((select delivery_fee from public.parent_orders where id=current_setting('test.shipping.single_parent')::uuid),15::numeric,'single mode applies the general-zone fee once to the parent');
select is((select sum(delivery_fee) from public.orders where parent_order_id=current_setting('test.shipping.single_parent')::uuid),15::numeric,'single mode records one delivery fee across child orders');
select is((select count(*)::integer from public.orders where parent_order_id=current_setting('test.shipping.single_parent')::uuid and delivery_fee>0),1,'only one child order carries the shared delivery amount');
select is((select sum(total_amount) from public.orders where parent_order_id=current_setting('test.shipping.single_parent')::uuid),(select total_amount from public.parent_orders where id=current_setting('test.shipping.single_parent')::uuid),'child totals reconcile to the parent total in single mode');
select is((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where o.parent_order_id=current_setting('test.shipping.single_parent')::uuid),(select total_amount from public.parent_orders where id=current_setting('test.shipping.single_parent')::uuid),'payment totals reconcile to the parent total in single mode');

reset role;
update public.app_settings set value='"per_store"'::jsonb where key='shipping.delivery_fee_mode';
set local role authenticated;
select set_config('request.jwt.claim.sub','96000000-0000-4000-8000-000000000001',true);
select is(public.get_public_checkout_details()->>'delivery_fee_mode','per_store','admin-selected per-store mode is returned to checkout');
insert into public.carts(id,user_id,vendor_id) values
 ('96000000-0000-4000-8000-000000000053','96000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000011'),
 ('96000000-0000-4000-8000-000000000054','96000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000012');
insert into public.cart_items(id,cart_id,product_id,quantity,unit_price) values
 ('96000000-0000-4000-8000-000000000063','96000000-0000-4000-8000-000000000053','96000000-0000-4000-8000-000000000021',1,100),
 ('96000000-0000-4000-8000-000000000064','96000000-0000-4000-8000-000000000054','96000000-0000-4000-8000-000000000022',1,100);
select set_config('test.shipping.per_store_key',md5('96000000-0000-4000-8000-000000000001:'||string_agg(c.id::text||'/'||ci.id::text||'/'||coalesce(ci.variant_id::text,'')||'/'||ci.quantity::text||'/'||coalesce(c.coupon_id::text,''),'|' order by c.id,ci.id)),true)
from public.carts c join public.cart_items ci on ci.cart_id=c.id
where c.user_id='96000000-0000-4000-8000-000000000001';
select set_config('test.shipping.per_store_parent',parent_order_id::text,true)
from public.create_parent_order_with_options('96000000-0000-4000-8000-000000000031',null,'cash',current_setting('test.shipping.per_store_key'));
select is((select delivery_fee from public.parent_orders where id=current_setting('test.shipping.per_store_parent')::uuid),90::numeric,'per-store mode preserves each store zone fee');
select is((select sum(delivery_fee) from public.orders where parent_order_id=current_setting('test.shipping.per_store_parent')::uuid),90::numeric,'per-store child fees reconcile to the parent delivery fee');
select is((select sum(total_amount) from public.orders where parent_order_id=current_setting('test.shipping.per_store_parent')::uuid),(select total_amount from public.parent_orders where id=current_setting('test.shipping.per_store_parent')::uuid),'child totals reconcile to the parent total in per-store mode');
select is((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where o.parent_order_id=current_setting('test.shipping.per_store_parent')::uuid),(select total_amount from public.parent_orders where id=current_setting('test.shipping.per_store_parent')::uuid),'payment totals reconcile to the parent total in per-store mode');

reset role;
update public.app_settings set value='1'::jsonb where key='shipping.max_orders_per_day';
set local role authenticated;
select set_config('request.jwt.claim.sub','96000000-0000-4000-8000-000000000001',true);
select is(public.get_public_checkout_details()->>'max_orders_per_day','1','checkout settings expose the global daily delivery cap');
insert into public.carts(id,user_id,vendor_id) values
 ('96000000-0000-4000-8000-000000000055','96000000-0000-4000-8000-000000000001','96000000-0000-4000-8000-000000000011');
insert into public.cart_items(id,cart_id,product_id,quantity,unit_price)
values('96000000-0000-4000-8000-000000000065','96000000-0000-4000-8000-000000000055','96000000-0000-4000-8000-000000000021',1,100);
select set_config('test.shipping.limit_key',md5('96000000-0000-4000-8000-000000000001:'||string_agg(c.id::text||'/'||ci.id::text||'/'||coalesce(ci.variant_id::text,'')||'/'||ci.quantity::text||'/'||coalesce(c.coupon_id::text,''),'|' order by c.id,ci.id)),true)
from public.carts c join public.cart_items ci on ci.cart_id=c.id
where c.user_id='96000000-0000-4000-8000-000000000001';
select throws_ok($$select * from public.create_parent_order_with_options('96000000-0000-4000-8000-000000000031',null,'cash',current_setting('test.shipping.limit_key'))$$,'P0001',null,'global daily delivery limit blocks further orders on the server');

select * from finish();
rollback;
