begin;
select plan(83);
select has_column('public','merchant_ledger_entries','order_value','ledger report snapshot column exists');

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values
 ('41000000-0000-0000-0000-000000000001','authenticated','authenticated','distribution-customer@example.test','test',now(),'{}',now(),now()),
 ('41000000-0000-0000-0000-000000000002','authenticated','authenticated','distribution-merchant-a@example.test','test',now(),'{}',now(),now()),
 ('41000000-0000-0000-0000-000000000003','authenticated','authenticated','distribution-merchant-b@example.test','test',now(),'{}',now(),now()),
 ('41000000-0000-0000-0000-000000000004','authenticated','authenticated','distribution-staff@example.test','test',now(),'{}',now(),now()),
 ('41000000-0000-0000-0000-000000000005','authenticated','authenticated','distribution-owner@example.test','test',now(),'{}',now(),now()),
 ('41000000-0000-0000-0000-000000000006','authenticated','authenticated','distribution-empty-merchant@example.test','test',now(),'{}',now(),now());
update public.profiles set role='vendor' where id in ('41000000-0000-0000-0000-000000000002','41000000-0000-0000-0000-000000000003','41000000-0000-0000-0000-000000000006');
update public.profiles set role='admin',staff_permissions_enforced=true where id='41000000-0000-0000-0000-000000000004';
update public.profiles set role='super_admin' where id='41000000-0000-0000-0000-000000000005';
insert into public.vendors(id,owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,store_address,national_id_front_url,national_id_back_url,status,is_open)
values
 ('41000000-0000-0000-0000-000000000011','41000000-0000-0000-0000-000000000002','Distribution Store A','Merchant A','01000000000','distribution-merchant-a@example.test','cr-a','tax-a','address','front','back','approved',true),
 ('41000000-0000-0000-0000-000000000012','41000000-0000-0000-0000-000000000003','Distribution Store B','Merchant B','01000000001','distribution-merchant-b@example.test','cr-b','tax-b','address','front','back','approved',true),
 ('41000000-0000-0000-0000-000000000013','41000000-0000-0000-0000-000000000002','Empty Distribution Store','Merchant A','01000000002','distribution-merchant-a@example.test','cr-c','tax-c','address','front','back','rejected',false),
 ('41000000-0000-0000-0000-000000000014','41000000-0000-0000-0000-000000000002','Foreign Currency Store','Merchant A','01000000003','distribution-merchant-a@example.test','cr-d','tax-d','address','front','back','rejected',false);
insert into public.orders(id,order_number,customer_id,vendor_id,status,payment_method,payment_status,subtotal,discount_amount,tax_amount,delivery_fee,service_fee,total_amount,currency,exchange_rate_to_base)
values
 ('41000000-0000-0000-0000-000000000021','MJ-DIST-CASH','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000011','out_for_delivery','cash','pending',1000,100,50,10,5,965,'EGP',1),
 ('41000000-0000-0000-0000-000000000022','MJ-DIST-INSTA','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000011','out_for_delivery','instapay','pending',800,0,0,0,0,800,'EGP',1),
 ('41000000-0000-0000-0000-000000000023','MJ-DIST-VODA','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000012','out_for_delivery','vodafone_cash','pending',500,0,0,0,0,500,'EGP',1),
 ('41000000-0000-0000-0000-000000000024','MJ-DIST-CASH-ADMIN','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000012','out_for_delivery','cash','pending',100,0,0,0,0,100,'EGP',1),
 ('41000000-0000-0000-0000-000000000025','MJ-DIST-CASH-BATCH','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000011','out_for_delivery','cash','pending',100,0,0,0,0,100,'EGP',1),
 ('41000000-0000-0000-0000-000000000026','MJ-DIST-DELETE','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000011','pending','cash','pending',100,0,0,0,0,100,'EGP',1),
 ('41000000-0000-0000-0000-000000000027','MJ-DIST-USD','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000014','delivered','cash','pending',10,0,0,0,0,10,'USD',50);
insert into public.currencies(code,name_ar,name_en,symbol,decimal_places,rate_to_base,is_active,is_default,is_base)
values('USD','دولار اختباري','Test dollar','USD',2,50,false,false,false)
on conflict(code) do nothing;
insert into public.payments(id,order_id,method,status,amount,currency,receipt_path)
values
 ('41000000-0000-0000-0000-000000000031','41000000-0000-0000-0000-000000000021','cash','pending',965,'EGP',null),
 ('41000000-0000-0000-0000-000000000032','41000000-0000-0000-0000-000000000022','instapay','pending',800,'EGP','distribution-test.receipt'),
 ('41000000-0000-0000-0000-000000000033','41000000-0000-0000-0000-000000000023','vodafone_cash','pending',500,'EGP','distribution-test.receipt'),
 ('41000000-0000-0000-0000-000000000034','41000000-0000-0000-0000-000000000024','cash','pending',100,'EGP',null),
 ('41000000-0000-0000-0000-000000000035','41000000-0000-0000-0000-000000000025','cash','pending',100,'EGP',null),
 ('41000000-0000-0000-0000-000000000036','41000000-0000-0000-0000-000000000026','cash','pending',100,'EGP',null),
 ('41000000-0000-0000-0000-000000000037','41000000-0000-0000-0000-000000000027','cash','pending',10,'USD',null);
insert into public.invoices(id,order_id,total_amount)
values('41000000-0000-0000-0000-000000000039','41000000-0000-0000-0000-000000000026',100);
insert into public.orders(id,order_number,customer_id,vendor_id,status,payment_method,payment_status,subtotal,total_amount,delivered_at)
values('41000000-0000-0000-0000-000000000028','MJ-DIST-FAILED-COD','41000000-0000-0000-0000-000000000001','41000000-0000-0000-0000-000000000011','delivered','cash','failed',25,25,now());
insert into public.payments(id,order_id,method,status,amount,currency,receipt_path)
values('41000000-0000-0000-0000-000000000038','41000000-0000-0000-0000-000000000028','cash','failed',25,'EGP',null);
insert into public.merchant_settlements(id,vendor_id,amount,currency,status,method,exchange_rate_to_base,created_by)
values('41000000-0000-0000-0000-000000000052','41000000-0000-0000-0000-000000000012',2,'USD','pending','bank_transfer',50,'41000000-0000-0000-0000-000000000004');
update public.profiles set staff_permissions_enforced=true where id='41000000-0000-0000-0000-000000000004';
insert into public.staff_permission_grants(profile_id,permission_key) values
 ('41000000-0000-0000-0000-000000000004','settlements.manage'),
 ('41000000-0000-0000-0000-000000000004','payments.manage'),
 ('41000000-0000-0000-0000-000000000004','commissions.manage'),
 ('41000000-0000-0000-0000-000000000004','stores.manage');
insert into public.commission_rules(vendor_id,rate_percent,starts_at,created_by) values
 ('41000000-0000-0000-0000-000000000011',10,now()-interval '1 day','41000000-0000-0000-0000-000000000004'),
 ('41000000-0000-0000-0000-000000000012',5,now()-interval '1 day','41000000-0000-0000-0000-000000000004');

set local role authenticated;
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000004',true);
select lives_ok($$select public.set_vendor_finance_components('41000000-0000-0000-0000-000000000011',true,false,true)$$,'finance staff can configure independent per-store entitlement components');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000002',true);
select lives_ok($$select public.transition_order_status('41000000-0000-0000-0000-000000000021','delivered')$$,'COD order can be delivered before cash confirmation');
select is((select net_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='cash_due'),-965::numeric,'delivered unconfirmed COD is recorded as a merchant collection obligation');
select is((select count(*)::int from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='payment_collection'),0,'cash option alone does not record received money');
select is((select gross_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='order_accrual'),955::numeric,'per-store tax and service-fee options are included, but delivery is excluded');
select is((select commission_basis from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='order_accrual'),900::numeric,'platform commission basis remains discounted product value');
select is((select commission_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='order_accrual'),90::numeric,'commission is calculated once');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000003',true);
select lives_ok($$select public.transition_order_status('41000000-0000-0000-0000-000000000023','delivered')$$,'second merchant can deliver its own order');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000002',true);
select lives_ok($$select public.transition_order_status('41000000-0000-0000-0000-000000000022','delivered')$$,'merchant can deliver its electronic-payment order');
select lives_ok($$select public.transition_order_status('41000000-0000-0000-0000-000000000025','delivered')$$,'merchant can deliver a second COD order for aggregate reconciliation');

select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000004',true);
select lives_ok($$select public.review_payment('41000000-0000-0000-0000-000000000031','paid',null,'merchant')$$,'confirmed COD records the merchant as collector');
select lives_ok($$select public.review_payment('41000000-0000-0000-0000-000000000032','paid',null)$$,'confirmed InstaPay is recorded as received by administration');
select lives_ok($$select public.review_payment('41000000-0000-0000-0000-000000000033','paid',null)$$,'confirmed Vodafone Cash is recorded as received by administration');
select lives_ok($$select public.review_payment('41000000-0000-0000-0000-000000000035','paid',null,'merchant')$$,'second COD collection is confirmed for aggregate receipt allocation');
select is((select collection_party from public.payments where id='41000000-0000-0000-0000-000000000031'),'merchant','cash collection owner is stored distinctly');
select is((select net_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000022' and entry_type='order_accrual'),720::numeric,'merchant net entitlement is after one commission deduction');
select is((select sum(amount_base) from jsonb_to_recordset((public.get_merchant_finance_statement('41000000-0000-0000-0000-000000000011',now()-interval '1 day',now()+interval '1 day',1,50)->'items')) as x(amount_base numeric,entry_type text) where entry_type='payment_collection'),1865::numeric,'statement includes only confirmed collected payments');
select ok((public.get_admin_merchant_finance_statement('41000000-0000-0000-0000-000000000011',now()-interval '1 day',now()+interval '1 day',1,50)->>'total_count')::integer>0,'admin finance statement RPC returns a paginated ledger to authorized staff');
select lives_ok($$select public.record_admin_cod_receipt('41000000-0000-0000-0000-000000000011',1000,'COD-RECEIPT-001','Batch COD remittance','41000000-0000-0000-0000-000000000041')$$,'administration can record one aggregate COD receipt across multiple orders');
select is((select count(*)::int from public.merchant_ledger_entries where idempotency_key like 'admin-cod:41000000-0000-0000-0000-000000000041:%'),2,'aggregate receipt creates one auditable allocation per affected order');
select is((select gross_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and idempotency_key like 'admin-cod:41000000-0000-0000-0000-000000000041:%'),965::numeric,'aggregate receipt allocates to the oldest COD due first');
select is((select gross_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000025' and idempotency_key like 'admin-cod:41000000-0000-0000-0000-000000000041:%'),35::numeric,'aggregate receipt continues to the next oldest COD due');
select lives_ok($$select public.record_admin_cod_receipt('41000000-0000-0000-0000-000000000011',1000,'COD-RECEIPT-001','Batch COD remittance','41000000-0000-0000-0000-000000000041')$$,'repeated aggregate COD receipt call returns the original allocations');
select is((select cod_due_base from public.get_admin_cod_receipt_summary('41000000-0000-0000-0000-000000000011')),65::numeric,'aggregate COD summary reports the remaining amount after the receipt');
select lives_ok($$select public.review_payment_refund('41000000-0000-0000-0000-000000000031','Customer refund','REFUND-COD-001','admin')$$,'owner can record a COD refund paid by administration');
select is((select refund_party from public.payments where id='41000000-0000-0000-0000-000000000031'),'admin','actual refund payer is saved on the payment');
select is((select net_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='payment_refund'),-965::numeric,'administration-funded COD refund is charged to the merchant account');
select is((select count(*)::int from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='reversal'),2,'refund appends reversals for the accrual and cash obligation');
select is((select sum(net_amount) from public.merchant_ledger_entries where vendor_id='41000000-0000-0000-0000-000000000011'),745::numeric,'refund, COD remittance, and other order balances reconcile without editing prior entries');

select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000004',true);
select lives_ok($$select public.create_merchant_settlement('41000000-0000-0000-0000-000000000012',100,'bank_transfer','Payout','41000000-0000-0000-0000-000000000051')$$,'settlement can reserve an available merchant balance');
select is((select count(*)::int from public.merchant_settlements where idempotency_key='41000000-0000-0000-0000-000000000051'),1,'settlement creation is idempotent by request key');
select lives_ok($$select public.create_merchant_settlement('41000000-0000-0000-0000-000000000012',100,'bank_transfer','Payout','41000000-0000-0000-0000-000000000051')$$,'repeated settlement request returns the original reservation');
select throws_ok($$select public.create_merchant_settlement('41000000-0000-0000-0000-000000000012',100,'bank_transfer','Changed payout note','41000000-0000-0000-0000-000000000051')$$,'22023',null,'a settlement key cannot be replayed with a changed payload');
select lives_ok($$select public.confirm_merchant_settlement((select id from public.merchant_settlements where idempotency_key='41000000-0000-0000-0000-000000000051'),'PAYOUT-REF-001')$$,'settlement records a payout with an external reference');
select lives_ok($$select public.confirm_merchant_settlement((select id from public.merchant_settlements where idempotency_key='41000000-0000-0000-0000-000000000051'),'PAYOUT-REF-001')$$,'repeating settlement confirmation is idempotent');
select is((select count(*)::int from public.merchant_ledger_entries where settlement_id=(select id from public.merchant_settlements where idempotency_key='41000000-0000-0000-0000-000000000051') and entry_type='payout'),1,'only one payout entry exists for the settlement');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000003',true);
select is((select balance from public.get_merchant_finance_summary('41000000-0000-0000-0000-000000000012')),375::numeric,'merchant summary equals confirmed accrual less payout');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000004',true);
select lives_ok($$select public.review_payment('41000000-0000-0000-0000-000000000034','paid',null,'admin','COD-ADMIN-034')$$,'administration can confirm a COD payment before delivery');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000003',true);
select lives_ok($$select public.transition_order_status('41000000-0000-0000-0000-000000000024','delivered')$$,'merchant can deliver the already-paid COD order');
select is((select count(*)::int from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000024' and entry_type='cash_due'),0,'pre-collected admin COD does not create a merchant cash obligation');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000005',true);
select lives_ok($$select public.review_payment_refund('41000000-0000-0000-0000-000000000034','Merchant refunded directly','REFUND-COD-002','merchant')$$,'owner can record a COD refund paid by the merchant');
select is((select net_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000024' and entry_type='payment_refund'),100::numeric,'merchant-funded refund returns the administration-held COD to merchant entitlement');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000003',true);
select is((select balance from public.get_merchant_finance_summary('41000000-0000-0000-0000-000000000012')),475::numeric,'merchant balance reflects refund funds due from administration');
select is((select reserved from public.get_merchant_finance_summary('41000000-0000-0000-0000-000000000012')),100::numeric,'pending settlement reserve is converted to the base currency using its saved exchange rate');
select is((select available from public.get_merchant_finance_summary('41000000-0000-0000-0000-000000000012')),375::numeric,'merchant available balance subtracts the converted reserve without becoming a negative payout');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000002',true);
select is((select cash_due from public.get_merchant_finance_period_summary('41000000-0000-0000-0000-000000000011',now()-interval '1 day',now()+interval '1 day')),25::numeric,'failed COD payment on a delivered order remains outstanding');

select throws_ok($$select public.get_merchant_finance_statement('41000000-0000-0000-0000-000000000011',null,null,1,50)$$,'42501',null,'merchant cannot open another store statement');
select is((select count(*)::int from public.merchant_ledger_entries where vendor_id='41000000-0000-0000-0000-000000000011'),0,'RLS does not expose another store ledger rows');
select is((public.get_merchant_finance_statement('41000000-0000-0000-0000-000000000012',now()-interval '1 day',now()+interval '1 day',1,50)->>'closing_balance')::numeric,
  (select balance from public.get_merchant_finance_summary('41000000-0000-0000-0000-000000000012')),'paginated statement closing balance matches the account summary');

select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000004',true);
select is((select reserved from public.get_admin_merchant_finance_accounts(null,null) where vendor_id='41000000-0000-0000-0000-000000000012'),100::numeric,'admin account summary uses the base-currency value of pending settlements');
select is((select reserved from public.get_admin_merchant_finance_balances() where vendor_id='41000000-0000-0000-0000-000000000012'),100::numeric,'admin settlement balances use the base-currency value of pending settlements');
select is((select cash_due from public.get_admin_merchant_finance_accounts(now()-interval '1 day',now()+interval '1 day') where vendor_id='41000000-0000-0000-0000-000000000011'),25::numeric,'admin account summary counts failed COD as still uncollected');
select ok(exists(select 1 from public.get_admin_merchant_finance_accounts(null,null) where vendor_id='41000000-0000-0000-0000-000000000013'),'finance accounts include non-approved stores so historical balances are not hidden');
select is((select delivered_order_count from public.get_admin_vendor_summary() where vendor_id='41000000-0000-0000-0000-000000000014'),1::bigint,'store summary counts all delivered orders rather than a paginated sample');
select is((select delivered_sales from public.get_admin_vendor_summary() where vendor_id='41000000-0000-0000-0000-000000000014'),500::numeric,'store order value is converted to the base currency');
select throws_ok($$select public.admin_delete_vendor('41000000-0000-0000-0000-000000000013')$$,'42501',null,'non-owner administrators cannot permanently delete stores');

select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000005',true);
select is((public.admin_delete_order('41000000-0000-0000-0000-000000000026')->>'status'),'deleted','owner can delete an unlinked pending order');
select is((select count(*)::int from public.orders where id='41000000-0000-0000-0000-000000000026'),0,'removed order is hidden from the administrator order view');
select is((select count(*)::int from public.payments where id='41000000-0000-0000-0000-000000000036'),0,'payments for a removed order are hidden from administrator views');
select is((select count(*)::int from public.invoices where order_id='41000000-0000-0000-0000-000000000026'),0,'invoices for a removed order are hidden from administrator views');
select is((public.admin_delete_order('41000000-0000-0000-0000-000000000026')->>'changed'),'false','repeating order removal is idempotent');
select is((public.admin_delete_order('41000000-0000-0000-0000-000000000021')->>'status'),'deleted','owner can remove an order with confirmed or refunded payments');
select is((select count(*)::int from public.orders where id='41000000-0000-0000-0000-000000000021'),0,'financially linked order is hidden after removal');
select is((select count(*)::int from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000021' and entry_type='reversal'),2,'removal preserves existing refund reversals without duplicating them');
select is((public.admin_delete_order('41000000-0000-0000-0000-000000000022')->>'status'),'deleted','paid order with an un-reversed entitlement can be removed');
select is((public.admin_delete_order('41000000-0000-0000-0000-000000000022')->>'changed'),'false','repeating paid-order removal does not create another reversal');
select is((select count(*)::int from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000022' and entry_type='reversal'),1,'exactly one reversal is posted for the paid order accrual');
select is((select net_amount from public.merchant_ledger_entries where order_id='41000000-0000-0000-0000-000000000022' and entry_type='reversal'),-720::numeric,'removal reverses the merchant net entitlement after commission');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000002',true);
select is((select count(*)::int from public.orders where id='41000000-0000-0000-0000-000000000022'),0,'owning merchant cannot view a removed order');
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000001',true);
select is((select count(*)::int from public.orders where id='41000000-0000-0000-0000-000000000022'),0,'customer cannot view a removed order');
reset role;
select is((select count(*)::int from public.orders where id='41000000-0000-0000-0000-000000000026' and admin_deleted_at is not null),1,'removed order remains stored for internal audit');
select is((select count(*)::int from public.payments where id='41000000-0000-0000-0000-000000000036'),1,'payment record is retained internally');
select is((select count(*)::int from public.invoices where id='41000000-0000-0000-0000-000000000039'),1,'invoice record is retained internally');
set local role authenticated;
select set_config('request.jwt.claim.sub','41000000-0000-0000-0000-000000000005',true);
select is(public.admin_delete_vendor('41000000-0000-0000-0000-000000000013'),'deleted','owner can delete a store with no historical references');
select is((select count(*)::int from public.vendors where id='41000000-0000-0000-0000-000000000013'),0,'eligible store is permanently removed');
select is(public.admin_delete_vendor('41000000-0000-0000-0000-000000000011'),'linked','store with orders or ledger rows cannot be deleted');
select is((select count(*)::int from public.vendors where id='41000000-0000-0000-0000-000000000011'),1,'linked store remains after delete is refused');
select is(public.admin_delete_merchant_account('41000000-0000-0000-0000-000000000006'),'deleted','owner can delete an unreferenced merchant account');
select is((select count(*)::int from auth.users where id='41000000-0000-0000-0000-000000000006'),0,'eligible account is removed from authentication');
select is((select count(*)::int from public.profiles where id='41000000-0000-0000-0000-000000000006'),0,'eligible account profile is removed with authentication');
select is(public.admin_delete_merchant_account('41000000-0000-0000-0000-000000000002'),'linked','merchant account with owned stores and financial history cannot be deleted');
select is((select count(*)::int from auth.users where id='41000000-0000-0000-0000-000000000002'),1,'linked merchant authentication remains after delete is refused');

select * from finish();
rollback;
