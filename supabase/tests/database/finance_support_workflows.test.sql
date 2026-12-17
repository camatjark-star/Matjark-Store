begin;
select plan(21);

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values
 ('10000000-0000-0000-0000-000000000001','authenticated','authenticated','finance-customer@example.test','test',now(),'{"full_name":"Test Customer"}',now(),now()),
 ('10000000-0000-0000-0000-000000000002','authenticated','authenticated','finance-merchant@example.test','test',now(),'{"full_name":"Test Merchant"}',now(),now()),
 ('10000000-0000-0000-0000-000000000003','authenticated','authenticated','finance-admin@example.test','test',now(),'{"full_name":"Test Staff"}',now(),now()),
 ('10000000-0000-0000-0000-000000000004','authenticated','authenticated','finance-outsider@example.test','test',now(),'{"full_name":"Test Outsider"}',now(),now());
update public.profiles set role='vendor' where id='10000000-0000-0000-0000-000000000002';
update public.profiles set role='admin' where id='10000000-0000-0000-0000-000000000003';
insert into public.vendors(id,owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,store_address,national_id_front_url,national_id_back_url,status,is_open)
values('10000000-0000-0000-0000-000000000011','10000000-0000-0000-0000-000000000002','Workflow Store','Test Merchant','01000000000','finance-merchant@example.test','test-cr','test-tax','Test address','front','back','approved',true);
insert into public.orders(id,order_number,customer_id,vendor_id,status,payment_method,subtotal,discount_amount,total_amount)
values('10000000-0000-0000-0000-000000000021','MJ-WORKFLOW-01','10000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000011','pending','instapay',1000,100,900);
insert into public.payments(id,order_id,method,status,amount,currency,receipt_path)
values('10000000-0000-0000-0000-000000000031','10000000-0000-0000-0000-000000000021','instapay','pending',900,'EGP','finance-test.receipt');
update public.profiles set staff_permissions_enforced=true where id='10000000-0000-0000-0000-000000000003';
insert into public.staff_permission_grants(profile_id,permission_key) values
 ('10000000-0000-0000-0000-000000000003','support.manage'),
 ('10000000-0000-0000-0000-000000000003','commissions.manage'),
 ('10000000-0000-0000-0000-000000000003','settlements.manage'),
 ('10000000-0000-0000-0000-000000000003','payments.manage');

set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
select lives_ok($$insert into public.commission_rules(vendor_id,rate_percent,starts_at,created_by) values('10000000-0000-0000-0000-000000000011',10,now()-interval '1 day','10000000-0000-0000-0000-000000000003')$$,'commission manager can create a scoped commission rule');
select lives_ok($$select public.review_payment('10000000-0000-0000-0000-000000000031','paid',null)$$,'payment staff can confirm an electronic payment before order delivery');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select lives_ok($$do $do$ begin
  perform public.transition_order_status('10000000-0000-0000-0000-000000000021','accepted');
  perform public.transition_order_status('10000000-0000-0000-0000-000000000021','preparing');
  perform public.transition_order_status('10000000-0000-0000-0000-000000000021','ready');
  perform public.transition_order_status('10000000-0000-0000-0000-000000000021','out_for_delivery');
  perform public.transition_order_status('10000000-0000-0000-0000-000000000021','delivered');
end $do$ $$,'merchant can complete the normal order status workflow');
select is((select count(*)::int from public.merchant_ledger_entries where order_id='10000000-0000-0000-0000-000000000021'),2,'delivery and confirmed payment each create one idempotent ledger event');
select is((select commission_amount from public.merchant_ledger_entries where order_id='10000000-0000-0000-0000-000000000021' and entry_type='order_accrual'),90::numeric,'commission applies once to the discounted product subtotal');
select is((select net_amount from public.merchant_ledger_entries where order_id='10000000-0000-0000-0000-000000000021' and entry_type='order_accrual'),810::numeric,'merchant balance accrues net sales after commission');
select lives_ok($$select public.create_support_ticket('vendor','10000000-0000-0000-0000-000000000011',null,'Merchant account help','account','Please help with my store')$$,'merchant can create a merchant-scoped support ticket');
select is((select count(*)::int from public.merchant_ledger_entries where vendor_id='10000000-0000-0000-0000-000000000011'),2,'merchant can read its own financial ledger');
select throws_ok($$insert into public.merchant_ledger_entries(vendor_id,entry_type,net_amount) values('10000000-0000-0000-0000-000000000011','adjustment',1)$$,'42501',null,'merchant cannot insert or alter ledger entries directly');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000001',true);
select lives_ok($$select public.create_support_ticket('customer',null,'10000000-0000-0000-0000-000000000021','Order help','orders','Please help with this order')$$,'customer can create an order-scoped support ticket');
select is((select count(*)::int from public.support_tickets where subject='Order help'),1,'customer can read its own support ticket');
select lives_ok($$select public.reply_support_ticket((select id from public.support_tickets where subject='Order help'),'Here is more information')$$,'customer can reply to its open support ticket');
select is((select count(*)::int from public.merchant_ledger_entries where vendor_id='10000000-0000-0000-0000-000000000011'),0,'customer cannot read merchant ledger entries');
select is((select count(*)::int from public.support_tickets where subject='Merchant account help'),0,'customer cannot read merchant support tickets');

select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000003',true);
select lives_ok($$select public.admin_support_reply((select id from public.support_tickets where subject='Order help'),'We are reviewing this',true,'in_progress','high',null)$$,'support staff can update ticket state and add an internal note');
select is((select count(*)::int from public.support_messages where is_internal and body='We are reviewing this'),1,'staff internal note is saved separately from customer replies');
select lives_ok($$select public.create_merchant_settlement('10000000-0000-0000-0000-000000000011',300,'bank_transfer','Monthly payout')$$,'settlement staff can reserve an available amount');
select lives_ok($$select public.confirm_merchant_settlement((select id from public.merchant_settlements where vendor_id='10000000-0000-0000-0000-000000000011' and status='pending'),'TEST-TRANSFER-REF')$$,'settlement staff can record a completed transfer with its reference');
select is((select status from public.merchant_settlements where vendor_id='10000000-0000-0000-0000-000000000011'),'paid','settlement reaches paid state');

reset role;
select set_config('request.jwt.claim.sub','10000000-0000-0000-0000-000000000002',true);
select is((select balance from public.get_merchant_finance_summary('10000000-0000-0000-0000-000000000011')),510::numeric,'merchant finance summary reconciles accrual and payout');
select ok(exists(select 1 from public.audit_logs where action='merchant_settlement_confirmed' and metadata->>'vendor_id'='10000000-0000-0000-0000-000000000011'),'settlement confirmation is audited for this merchant');

select * from finish();
rollback;
