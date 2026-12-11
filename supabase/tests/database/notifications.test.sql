begin;
select plan(18);

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values
 ('20000000-0000-0000-0000-000000000001','authenticated','authenticated','notify-customer-a@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000002','authenticated','authenticated','notify-customer-b@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000003','authenticated','authenticated','notify-merchant-a@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000004','authenticated','authenticated','notify-merchant-b@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000005','authenticated','authenticated','notify-staff@example.test','test',now(),'{}',now(),now()),
 ('20000000-0000-0000-0000-000000000006','authenticated','authenticated','notify-admin@example.test','test',now(),'{}',now(),now());
update public.profiles set role='vendor' where id in ('20000000-0000-0000-0000-000000000003','20000000-0000-0000-0000-000000000004');
update public.profiles set role='admin',staff_permissions_enforced=true where id in ('20000000-0000-0000-0000-000000000005','20000000-0000-0000-0000-000000000006');
insert into public.staff_permission_grants(profile_id,permission_key) values
 ('20000000-0000-0000-0000-000000000005','support.manage'),
 ('20000000-0000-0000-0000-000000000006','notifications.manage');
insert into public.notifications(user_id,title,body,category,recipient_role,required_permission,data) values
 ('20000000-0000-0000-0000-000000000001','{}','{}','order_updates','customer',null,'{}'),
 ('20000000-0000-0000-0000-000000000002','{}','{}','order_updates','customer',null,'{}'),
 ('20000000-0000-0000-0000-000000000003','{}','{}','merchant_orders','vendor',null,'{}'),
 ('20000000-0000-0000-0000-000000000004','{}','{}','merchant_orders','vendor',null,'{}'),
 ('20000000-0000-0000-0000-000000000005','{}','{}','admin_support','admin','support.manage','{}');
insert into public.notification_preferences(user_id,category,marketing_consent,push_enabled) values
 ('20000000-0000-0000-0000-000000000001','marketing_offers',true,true),
 ('20000000-0000-0000-0000-000000000002','marketing_offers',false,true);

set local role authenticated;
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
select is((select count(*)::int from public.notifications),1,'customer reads only their own notification');
select throws_ok($$insert into public.notifications(user_id,title,body) values(auth.uid(),'{}','{}')$$,'42501',null,'customer cannot forge a notification');
select throws_ok($$select public.send_admin_notification('customers',null,'Sale','Offer')$$,'42501',null,'customer cannot send a campaign');
select throws_ok($$insert into public.notification_preferences(user_id,category,marketing_consent) values('20000000-0000-0000-0000-000000000002','marketing_offers',true)$$,'42501',null,'customer cannot change another account preferences');

select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
select is((select count(*)::int from public.notifications),1,'merchant reads only their own store notifications');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000005',true);
select is((select count(*)::int from public.notifications where user_id='20000000-0000-0000-0000-000000000005'),1,'support staff reads their own scoped administration notification');
select set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000006',true);
select is((select count(*)::int from public.notifications),0,'staff without support permission cannot read support notices');
select is(public.send_admin_notification('customers',null,'Sale','Offer'),public.preview_notification_campaign_recipients(),'campaign reaches exactly the currently opted-in audience');
select is((select recipient_count from public.create_notification_campaign('Notification campaign','Scheduled campaign body',null,'/store',now(),now()+interval '1 day')),public.preview_notification_campaign_recipients(),'immediate campaign stores and delivers to its eligible audience');
select is((select status from public.create_notification_campaign('Future campaign','Future body',null,'/store',now()+interval '1 hour',now()+interval '2 hours')),'scheduled','future campaign remains scheduled until its start time');
select throws_ok($$select public.send_admin_notification('all',null,'Internal','Do not broadcast')$$,'22023',null,'unscoped all-user broadcasts are rejected');

reset role;
select is((select count(*)::int from public.notifications where user_id='20000000-0000-0000-0000-000000000001' and category='marketing_offers'),2,'opted-in customer receives the direct campaign and scheduled campaign');
select is((select count(*)::int from public.notifications where user_id='20000000-0000-0000-0000-000000000002' and category='marketing_offers'),0,'campaign excludes customers without marketing consent');
select is((select count(*)::int from public.notifications where data->>'campaign_id'=(select id::text from public.notification_campaigns where title='Notification campaign')),public.preview_notification_campaign_recipients(),'campaign materialization creates one notification for each eligible recipient');
select is((select count(*)::int from public.notifications where data->>'campaign_id'=(select id::text from public.notification_campaigns where title='Future campaign')) ,0,'scheduled campaign does not notify before its start time');
select is((select count(*)::int from public.notifications where user_id='20000000-0000-0000-0000-000000000005' and category='admin_support' and required_permission='support.manage'),1,'staff notifications are tagged with a permission scope');
select ok((select count(*) from pg_policies where schemaname='public' and tablename='notifications' and policyname='notifications_owner')=1,'recipient-only inbox policy exists');
select ok(not has_table_privilege('authenticated','public.notifications','INSERT'),'authenticated users have no direct notification insert privilege');
select * from finish();
rollback;
