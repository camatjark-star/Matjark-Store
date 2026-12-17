begin;
select plan(9);

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at)
values
 ('42000000-0000-0000-0000-000000000001','authenticated','authenticated','product-removal-customer@example.test','test',now(),'{}',now(),now()),
 ('42000000-0000-0000-0000-000000000002','authenticated','authenticated','product-removal-merchant@example.test','test',now(),'{}',now(),now()),
 ('42000000-0000-0000-0000-000000000003','authenticated','authenticated','product-removal-admin@example.test','test',now(),'{}',now(),now());

update public.profiles set role='vendor' where id='42000000-0000-0000-0000-000000000002';
update public.profiles set role='super_admin' where id='42000000-0000-0000-0000-000000000003';

insert into public.vendors(
  id,owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,
  store_address,national_id_front_url,national_id_back_url,status,is_open
)
values(
  '42000000-0000-0000-0000-000000000011','42000000-0000-0000-0000-000000000002',
  'Product Removal Store','Merchant','01000000000','product-removal-merchant@example.test',
  'product-removal-cr','product-removal-tax','address','front','back','approved',true
);

insert into public.products(id,vendor_id,name,price,slug)
values
 ('42000000-0000-0000-0000-000000000021','42000000-0000-0000-0000-000000000011','{"ar":"مرتبط"}',100,'product-removal-linked'),
 ('42000000-0000-0000-0000-000000000022','42000000-0000-0000-0000-000000000011','{"ar":"غير مرتبط"}',50,'product-removal-unlinked'),
 ('42000000-0000-0000-0000-000000000023','42000000-0000-0000-0000-000000000011','{"ar":"منتج التاجر"}',75,'product-removal-merchant');

insert into public.orders(id,order_number,customer_id,vendor_id,status,payment_method,payment_status,subtotal,total_amount)
values(
  '42000000-0000-0000-0000-000000000031','MJ-PRODUCT-REMOVAL',
  '42000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000011',
  'pending','cash','pending',100,100
);
insert into public.order_items(id,order_id,product_id,product_name,quantity,unit_price,total_amount)
values(
  '42000000-0000-0000-0000-000000000041','42000000-0000-0000-0000-000000000031',
  '42000000-0000-0000-0000-000000000021','{"ar":"مرتبط"}',1,100,100
);

set local role authenticated;
select set_config('request.jwt.claim.sub','42000000-0000-0000-0000-000000000002',true);
select throws_ok($$update public.products set admin_deleted_by='42000000-0000-0000-0000-000000000002' where id='42000000-0000-0000-0000-000000000023'$$,'42501',null,'merchants cannot alter removal audit fields');
select set_config('request.jwt.claim.sub','42000000-0000-0000-0000-000000000003',true);
select set_config('test.product_removal_result',public.admin_bulk_delete_products(array[
  '42000000-0000-0000-0000-000000000021'::uuid,
  '42000000-0000-0000-0000-000000000022'::uuid
],false)::text,true);
select is((current_setting('test.product_removal_result')::jsonb->>'deleted_count')::integer,1,'unlinked products are physically deleted');
select is((current_setting('test.product_removal_result')::jsonb->>'archived_count')::integer,1,'order-linked products are removed from the application without breaking history');
select is((select count(*)::integer from public.products where id='42000000-0000-0000-0000-000000000021'),0,'removed products no longer appear in the administrator product list');
select throws_ok($$update public.products set is_available=true where id='42000000-0000-0000-0000-000000000021'$$,'23514',null,'removed products cannot be reactivated or edited');
select is((public.admin_bulk_delete_products(array['42000000-0000-0000-0000-000000000021'::uuid],false)->>'already_deleted_count')::integer,1,'repeating removal is idempotent');

reset role;
select is((select count(*)::integer from public.products where id='42000000-0000-0000-0000-000000000021' and admin_deleted_at is not null and not is_available and admin_deleted_by='42000000-0000-0000-0000-000000000003'),1,'linked product remains stored as unavailable with its removal audit actor');
select is((select count(*)::integer from public.order_items where product_id='42000000-0000-0000-0000-000000000021'),1,'historical order item remains linked to its product');
select is((select count(*)::integer from public.products where id='42000000-0000-0000-0000-000000000022'),0,'unlinked product row is deleted');

select * from finish();
rollback;
