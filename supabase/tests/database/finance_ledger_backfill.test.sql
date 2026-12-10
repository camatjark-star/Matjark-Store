begin;
select plan(13);
insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values
 ('20000000-0000-0000-0000-000000000001','authenticated','authenticated','backfill-customer@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000002','authenticated','authenticated','backfill-merchant@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000003','authenticated','authenticated','backfill-staff@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000004','authenticated','authenticated','backfill-outsider@example.test','test',now(),'{}',now(),now());
update public.profiles set role='vendor' where id='20000000-0000-0000-0000-000000000002';
update public.profiles set role='admin',staff_permissions_enforced=true where id='20000000-0000-0000-0000-000000000003';
insert into public.staff_permission_grants(profile_id,permission_key) values('20000000-0000-0000-0000-000000000003','settlements.manage');
insert into public.vendors(id,owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,store_address,national_id_front_url,national_id_back_url,status,is_open)
 values('20000000-0000-0000-0000-000000000011','20000000-0000-0000-0000-000000000002','Backfill Store','Merchant','01000000000','backfill-merchant@example.test','cr','tax','address','front','back','approved',true);
insert into public.orders(id,order_number,customer_id,vendor_id,status,subtotal,discount_amount,total_amount,delivered_at,updated_at) values
 ('20000000-0000-0000-0000-000000000021','MJ-BF-HIST','20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000011','delivered',1000,100,900,now()-interval '2 days',now()-interval '2 days'),
 ('20000000-0000-0000-0000-000000000022','MJ-BF-FALLBACK','20000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000011','delivered',500,0,500,now()-interval '20 days',now()-interval '20 days');
insert into public.commission_rules(vendor_id,rate_percent,fixed_fee,starts_at,created_by)
 values('20000000-0000-0000-0000-000000000011',7.5,0,now()-interval '10 days','20000000-0000-0000-0000-000000000003');
set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',true);
select throws_ok($$select * from public.preview_merchant_ledger_backfill(null,null)$$,'42501',null,'unprivileged account cannot preview a financial backfill');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
create temporary table bf_first as select * from public.preview_merchant_ledger_backfill('20000000-0000-0000-0000-000000000011',null);
select is((select eligible_count from bf_first),1,'dated historical commission rule yields one eligible legacy order');
select is((select skipped_count from bf_first),1,'orders without dated rules are skipped without an explicit fallback');
select is((select gross_total from bf_first),900::numeric,'preview reconciles discounted delivered product subtotal');
create temporary table bf_first_commit as select * from public.commit_merchant_ledger_backfill((select run_id from bf_first));
select is((select posted_count from bf_first_commit),1,'commit posts only the previewed eligible entry');
select is((select commission_amount from public.merchant_ledger_entries where order_id='20000000-0000-0000-0000-000000000021'),67.5::numeric,'backfill applies dated commission rate to discounted subtotal');
select is((select effective_at from public.merchant_ledger_entries where order_id='20000000-0000-0000-0000-000000000021'),now()-interval '2 days','backfilled ledger retains original delivery date');
create temporary table bf_fallback as select * from public.preview_merchant_ledger_backfill('20000000-0000-0000-0000-000000000011',5);
select is((select eligible_count from bf_fallback),1,'explicit fallback makes only the unpriced delivered order eligible');
select is((select commission_rate from public.merchant_ledger_backfill_candidates where run_id=(select run_id from bf_fallback)),5::numeric,'fallback rate is snapshotted in preview');
create temporary table bf_fallback_commit as select * from public.commit_merchant_ledger_backfill((select run_id from bf_fallback));
select is((select posted_count from bf_fallback_commit),1,'explicit fallback preview commits once');
select is((select count(*)::int from public.merchant_ledger_entries where order_id in ('20000000-0000-0000-0000-000000000021','20000000-0000-0000-0000-000000000022') and entry_type='order_accrual'),2,'ledger has one accrual per historical order');
create temporary table bf_repeat as select * from public.preview_merchant_ledger_backfill('20000000-0000-0000-0000-000000000011',5);
select is((select eligible_count from bf_repeat),0,'repeat preview cannot duplicate already accrued orders');
select throws_ok($$select * from public.commit_merchant_ledger_backfill((select run_id from bf_first))$$,'42501',null,'posted backfill run cannot be committed twice');
select * from finish();
rollback;
