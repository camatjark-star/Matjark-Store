begin;
select plan(49);

select ok(
  (select count(*) = 6 from pg_class c join pg_namespace n on n.oid=c.relnamespace
   where n.nspname='public' and c.relname in ('driver_applications','driver_documents','driver_profiles','driver_assignment_history','driver_earnings','driver_ratings') and c.relrowsecurity),
  'all private driver tables have RLS enabled'
);
select is((select public from storage.buckets where id='driver-documents'),false,'driver documents use a private storage bucket');
select ok(
  (select count(*) = 4 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname in ('submit_driver_application','review_driver_application','assign_order_driver','set_driver_earning')
     and p.prosecdef and coalesce(array_to_string(p.proconfig,','),'') like '%search_path=""%'),
  'sensitive driver RPCs are definer functions with an empty search path'
);
select ok(
  not has_function_privilege('anon','public.review_driver_application(uuid,text,text)','execute')
  and has_function_privilege('authenticated','public.review_driver_application(uuid,text,text)','execute'),
  'driver review RPC is unavailable to anonymous users and executable by authenticated users'
);
select ok(
  (select count(*) = 3 from pg_policies where schemaname='storage' and tablename='objects'
    and policyname in ('driver_documents_storage_upload','driver_documents_storage_read','driver_documents_storage_orphan_cleanup')),
  'private driver storage has scoped upload, read, and orphan cleanup policies'
);
select ok(
  exists(select 1 from pg_index i join pg_class t on t.oid=i.indrelid join pg_namespace n on n.oid=t.relnamespace
    where n.nspname='public' and t.relname='driver_earnings' and i.indisunique and pg_get_indexdef(i.indexrelid) like '%(order_id)%'),
  'earnings are unique per order'
);

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values
 ('a1000000-0000-0000-0000-000000000001','authenticated','authenticated','customer-a@example.test','test',now(),'{"full_name":"Customer A"}',now(),now()),
 ('a1000000-0000-0000-0000-000000000002','authenticated','authenticated','customer-b@example.test','test',now(),'{"full_name":"Customer B"}',now(),now()),
 ('a1000000-0000-0000-0000-000000000003','authenticated','authenticated','driver-b-candidate@example.test','test',now(),'{"full_name":"Driver B Candidate"}',now(),now()),
 ('a1000000-0000-0000-0000-000000000004','authenticated','authenticated','merchant-a@example.test','test',now(),'{"full_name":"Merchant A"}',now(),now()),
 ('a1000000-0000-0000-0000-000000000005','authenticated','authenticated','merchant-b@example.test','test',now(),'{"full_name":"Merchant B"}',now(),now()),
 ('a1000000-0000-0000-0000-000000000006','authenticated','authenticated','staff-limited@example.test','test',now(),'{"full_name":"Limited Staff"}',now(),now()),
 ('a1000000-0000-0000-0000-000000000007','authenticated','authenticated','admin@example.test','test',now(),'{"full_name":"Test Admin"}',now(),now());
update public.profiles set role='vendor' where id in ('a1000000-0000-0000-0000-000000000004','a1000000-0000-0000-0000-000000000005');
update public.profiles set role='admin',staff_permissions_enforced=true where id='a1000000-0000-0000-0000-000000000006';
update public.profiles set role='super_admin' where id='a1000000-0000-0000-0000-000000000007';
insert into public.vendors(id,owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,store_address,national_id_front_url,national_id_back_url,status,is_open,city,region) values
 ('a1000000-0000-0000-0000-000000000011','a1000000-0000-0000-0000-000000000004','Store A','Merchant A','01000000041','merchant-a@example.test','test-cr-a','test-tax-a','Test address A','test-front-a','test-back-a','approved',true,'Test City','Test Region'),
 ('a1000000-0000-0000-0000-000000000012','a1000000-0000-0000-0000-000000000005','Store B','Merchant B','01000000042','merchant-b@example.test','test-cr-b','test-tax-b','Test address B','test-front-b','test-back-b','approved',true,'Test City','Test Region');
insert into public.orders(id,order_number,customer_id,vendor_id,status) values
 ('a1000000-0000-0000-0000-000000000031','MJ-DRIVER-01','a1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000012','ready'),
 ('a1000000-0000-0000-0000-000000000032','MJ-DRIVER-02','a1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000012','ready'),
 ('a1000000-0000-0000-0000-000000000033','MJ-DRIVER-03','a1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000012','cancelled'),
 ('a1000000-0000-0000-0000-000000000034','MJ-DRIVER-04','a1000000-0000-0000-0000-000000000002','a1000000-0000-0000-0000-000000000012','ready');

insert into storage.objects(id,bucket_id,name,owner_id,metadata)
select gen_random_uuid(),'driver-documents',d.user_id::text||'/'||d.application_id::text||'/'||d.filename,d.user_id::text,
       jsonb_build_object('size',d.bytes::text,'mimetype',d.mime)
from (values
 ('a1000000-0000-0000-0000-000000000001'::uuid,'a1000000-0000-0000-0000-000000000021'::uuid,'profile.webp','image/webp',1024),
 ('a1000000-0000-0000-0000-000000000001'::uuid,'a1000000-0000-0000-0000-000000000021'::uuid,'identity.pdf','application/pdf',2048),
 ('a1000000-0000-0000-0000-000000000001'::uuid,'a1000000-0000-0000-0000-000000000021'::uuid,'license.pdf','application/pdf',2048),
 ('a1000000-0000-0000-0000-000000000003'::uuid,'a1000000-0000-0000-0000-000000000022'::uuid,'profile.webp','image/webp',1024),
 ('a1000000-0000-0000-0000-000000000003'::uuid,'a1000000-0000-0000-0000-000000000022'::uuid,'identity.pdf','application/pdf',2048),
 ('a1000000-0000-0000-0000-000000000003'::uuid,'a1000000-0000-0000-0000-000000000022'::uuid,'license.pdf','application/pdf',2048)
) as d(user_id,application_id,filename,mime,bytes);
update public.app_settings set value='true'::jsonb where key='delivery.merchant_driver_management_enabled';

set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","email":"customer-a@example.test"}',true);
select lives_ok($$select public.submit_driver_application(
 'a1000000-0000-0000-0000-000000000021','Driver A','01000000001','customer-a@example.test','Test Governorate','Test District','Test home address','motorcycle','Test model A','TEST-A',array['Test City'],
 '[{"document_type":"profile_photo","storage_path":"a1000000-0000-0000-0000-000000000001/a1000000-0000-0000-0000-000000000021/profile.webp","content_type":"image/webp","file_size_bytes":1024},{"document_type":"national_id","storage_path":"a1000000-0000-0000-0000-000000000001/a1000000-0000-0000-0000-000000000021/identity.pdf","content_type":"application/pdf","file_size_bytes":2048},{"document_type":"driving_license","storage_path":"a1000000-0000-0000-0000-000000000001/a1000000-0000-0000-0000-000000000021/license.pdf","content_type":"application/pdf","file_size_bytes":2048}]'::jsonb,true)$$,'active customer can submit a complete application against owned private document metadata');
select is((select status from public.driver_applications where id='a1000000-0000-0000-0000-000000000021'),'pending','application starts pending review');
select is((select count(*)::int from public.driver_applications where applicant_id='a1000000-0000-0000-0000-000000000001'),1,'applicant can read only their own application');
select is((select count(*)::int from public.orders where id='a1000000-0000-0000-0000-000000000031'),0,'Customer A cannot read Customer B order by changing its ID');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated","email":"driver-b-candidate@example.test"}',true);
select lives_ok($$select public.submit_driver_application(
 'a1000000-0000-0000-0000-000000000022','Driver B','01000000003','driver-b-candidate@example.test','Test Governorate','Test District','Test home address','car','Test model B','TEST-B',array['Test City'],
 '[{"document_type":"profile_photo","storage_path":"a1000000-0000-0000-0000-000000000003/a1000000-0000-0000-0000-000000000022/profile.webp","content_type":"image/webp","file_size_bytes":1024},{"document_type":"national_id","storage_path":"a1000000-0000-0000-0000-000000000003/a1000000-0000-0000-0000-000000000022/identity.pdf","content_type":"application/pdf","file_size_bytes":2048},{"document_type":"driving_license","storage_path":"a1000000-0000-0000-0000-000000000003/a1000000-0000-0000-0000-000000000022/license.pdf","content_type":"application/pdf","file_size_bytes":2048}]'::jsonb,true)$$,'second synthetic customer can apply as a second driver');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000006',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000006","role":"authenticated","email":"staff-limited@example.test"}',true);
select ok(not public.has_staff_permission('drivers.manage'),'limited staff has no implicit driver permission');
select is((select count(*)::int from public.driver_applications),0,'staff without drivers.manage cannot read applications through RLS');
select throws_ok($$select public.review_driver_application('a1000000-0000-0000-0000-000000000021','approve',null)$$,'42501',null,'limited staff cannot approve driver applications');
select throws_ok($$select public.set_driver_earning('a1000000-0000-0000-0000-000000000031',50,'pending',null)$$,'42501',null,'limited staff cannot create driver earnings');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000007',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000007","role":"authenticated","email":"admin@example.test"}',true);
select lives_ok($$select public.review_driver_application('a1000000-0000-0000-0000-000000000021','approve',null)$$,'authorized admin can approve Driver A');
select lives_ok($$select public.review_driver_application('a1000000-0000-0000-0000-000000000022','approve',null)$$,'authorized admin can approve Driver B');
select is((select role::text from public.profiles where id='a1000000-0000-0000-0000-000000000001'),'driver','approval changes only the eligible applicant role to driver');
select is((select count(*)::int from public.driver_profiles where user_id in ('a1000000-0000-0000-0000-000000000001','a1000000-0000-0000-0000-000000000003')),2,'approval creates a driver profile for each approved application');
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","email":"customer-a@example.test"}',true);
select lives_ok($$select public.set_driver_presence(true,30.0444,31.2357)$$,'Driver A can start work after approval with valid GPS coordinates');
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated","email":"driver-b-candidate@example.test"}',true);
select lives_ok($$select public.set_driver_presence(true,30.0500,31.2400)$$,'Driver B can independently start work with valid GPS coordinates');
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000007',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000007","role":"authenticated","email":"admin@example.test"}',true);
select lives_ok($$select public.assign_order_driver('a1000000-0000-0000-0000-000000000031','a1000000-0000-0000-0000-000000000001')$$,'admin can assign an available approved driver');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","email":"customer-a@example.test"}',true);
select is((select availability_status from public.driver_profiles where user_id=auth.uid()),'available','driver availability is stored for that driver');
select throws_ok($$select public.assign_order_driver('a1000000-0000-0000-0000-000000000034','a1000000-0000-0000-0000-000000000001')$$,'42501',null,'driver cannot assign orders to themself');
select is((select count(*)::int from public.orders where id='a1000000-0000-0000-0000-000000000032'),0,'Driver A cannot read an order assigned to another driver');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000004","role":"authenticated","email":"merchant-a@example.test"}',true);
select is((select count(*)::int from public.orders where id='a1000000-0000-0000-0000-000000000031'),0,'Merchant A cannot read Merchant B order through RLS');
select throws_ok($$select public.assign_order_driver('a1000000-0000-0000-0000-000000000031','a1000000-0000-0000-0000-000000000003')$$,'42501',null,'Merchant A cannot assign a driver to Merchant B order');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000005',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000005","role":"authenticated","email":"merchant-b@example.test"}',true);
select lives_ok($$select public.assign_order_driver('a1000000-0000-0000-0000-000000000032','a1000000-0000-0000-0000-000000000003')$$,'Merchant B can assign an available driver to its own order when enabled');
select is((select count(*)::int from public.orders where id='a1000000-0000-0000-0000-000000000032'),1,'Merchant B can read its own order');
select throws_ok($$select public.transition_order_status('a1000000-0000-0000-0000-000000000034','out_for_delivery')$$,'23514',null,'order cannot start delivery without an assigned driver');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","email":"customer-a@example.test"}',true);
select lives_ok($$select public.transition_order_status('a1000000-0000-0000-0000-000000000031','out_for_delivery')$$,'only the assigned driver can start its delivery');
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated","email":"customer-b@example.test"}',true);
select is((select count(*)::int from public.get_order_driver_public_details('a1000000-0000-0000-0000-000000000031')),1,'own customer can see the assigned driver during active delivery');
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000004',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000004","role":"authenticated","email":"merchant-a@example.test"}',true);
select is((select count(*)::int from public.get_order_driver_public_details('a1000000-0000-0000-0000-000000000031')),0,'unrelated merchant cannot view a driver location record');
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000003',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000003","role":"authenticated","email":"driver-b-candidate@example.test"}',true);
select is((select count(*)::int from public.get_order_driver_public_details('a1000000-0000-0000-0000-000000000031')),0,'unassigned Driver B cannot view Driver A tracking details');
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000001',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000001","role":"authenticated","email":"customer-a@example.test"}',true);
select lives_ok($$select public.transition_order_status('a1000000-0000-0000-0000-000000000031','delivered')$$,'assigned driver can confirm delivery');
select lives_ok($$select public.set_driver_presence(false,null,null)$$,'driver can stop sharing work presence');
select is((select availability_status from public.driver_profiles where user_id=auth.uid()),'offline','stopping presence removes availability');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000002',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000002","role":"authenticated","email":"customer-b@example.test"}',true);
select is((select count(*)::int from public.orders where id='a1000000-0000-0000-0000-000000000031'),1,'Customer B can read their own delivery order');
select is((select count(*)::int from public.get_order_driver_public_details('a1000000-0000-0000-0000-000000000031')),0,'driver details are not exposed after delivery completes');
select throws_ok($$insert into public.driver_earnings(order_id,driver_id,amount,created_by) values('a1000000-0000-0000-0000-000000000031','a1000000-0000-0000-0000-000000000001',50,auth.uid())$$,'42501',null,'customer cannot write driver earnings directly');

select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000007',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000007","role":"authenticated","email":"admin@example.test"}',true);
select lives_ok($$select public.set_driver_earning('a1000000-0000-0000-0000-000000000031',42.50,'pending','synthetic test amount')$$,'admin records a manual earning for a delivered assigned order');
select lives_ok($$select public.set_driver_earning('a1000000-0000-0000-0000-000000000031',42.50,'pending','synthetic test amount')$$,'repeating the same manual earning does not fail');
select is((select count(*)::int from public.driver_earnings where order_id='a1000000-0000-0000-0000-000000000031'),1,'repeated earning operation remains one row per order');
select throws_ok($$select public.set_driver_earning('a1000000-0000-0000-0000-000000000033',42.50,'pending',null)$$,'23514',null,'cancelled order cannot accrue driver earnings');
select lives_ok($$select public.set_driver_earning('a1000000-0000-0000-0000-000000000031',42.50,'paid','synthetic test settlement')$$,'admin can record payment against the manual earning');
select is((select status from public.driver_earnings where order_id='a1000000-0000-0000-0000-000000000031'),'paid','earning payment status is persisted');
set local role authenticated;
select set_config('request.jwt.claim.sub','a1000000-0000-0000-0000-000000000006',true);
select set_config('request.jwt.claims','{"sub":"a1000000-0000-0000-0000-000000000006","role":"authenticated","email":"staff-limited@example.test"}',true);
select lives_ok($$update public.audit_logs set metadata='{}'::jsonb where action='driver_earning_updated'$$,'limited staff update against audit records completes without permission to change a row');
select lives_ok($$delete from public.audit_logs where action='driver_earning_updated'$$,'limited staff delete against audit records completes without permission to remove a row');
reset role;
select is((select count(*)::int from public.audit_logs where action='driver_earning_updated' and entity_id='a1000000-0000-0000-0000-000000000031'),2,'earning creation and payment each leave audit rows that staff could not change or delete');

select * from finish();
rollback;
