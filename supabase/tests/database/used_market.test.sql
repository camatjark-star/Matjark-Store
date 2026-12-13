begin;
select plan(21);

insert into auth.users(id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,created_at,updated_at) values
 ('39000000-0000-0000-0000-000000000001','authenticated','authenticated','used-seller@example.test','test',now(),'{}',now(),now()),
 ('39000000-0000-0000-0000-000000000002','authenticated','authenticated','used-buyer@example.test','test',now(),'{}',now(),now()),
 ('39000000-0000-0000-0000-000000000003','authenticated','authenticated','used-outsider@example.test','test',now(),'{}',now(),now()),
 ('39000000-0000-0000-0000-000000000004','authenticated','authenticated','used-reviewer@example.test','test',now(),'{}',now(),now());
update public.profiles set role='admin',staff_permissions_enforced=true where id='39000000-0000-0000-0000-000000000004';
insert into public.staff_permission_grants(profile_id,permission_key) values('39000000-0000-0000-0000-000000000004','used_listings.manage');

select ok((select relrowsecurity from pg_class where oid='public.used_listings'::regclass),'used listings have row-level security enabled');
select ok(has_function_privilege('authenticated','public.create_used_listing_inquiry(uuid,text)','execute'),'signed-in members can start in-platform inquiries');
select ok(not has_function_privilege('anon','public.create_used_listing_inquiry(uuid,text)','execute'),'visitors cannot create inquiries');
select ok(has_function_privilege('authenticated','public.review_used_listing(uuid,text,text,boolean)','execute'),'review function is callable through a signed-in session');
select ok(public.has_staff_permission_for_user('39000000-0000-0000-0000-000000000004','used_listings.manage'),'review staff permission can be scoped');

set local role authenticated;
select set_config('request.jwt.claim.sub','39000000-0000-0000-0000-000000000001',true);
insert into public.used_listings(id,owner_id,category_id,title,description,price,contact_phone,contact_phone_consent_at,condition)
values('39000000-0000-0000-0000-000000000101','39000000-0000-0000-0000-000000000002',(select id from public.used_listing_categories where slug='electronics'),'Camera for sale','A tested personal camera in excellent working condition.',4200,'+201001234567',now(),'like_new');
select is((select owner_id from public.used_listings where id='39000000-0000-0000-0000-000000000101'),'39000000-0000-0000-0000-000000000001'::uuid,'new listing owner is bound to the signed-in profile');
select is((select status from public.used_listings where id='39000000-0000-0000-0000-000000000101'),'pending','seller submissions always enter moderation');
select throws_ok($$update public.used_listings set status='published' where id='39000000-0000-0000-0000-000000000101'$$,'42501',null,'seller cannot publish by changing the status field');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','39000000-0000-0000-0000-000000000003',true);
select is((select count(*)::int from public.used_listings),0,'another member cannot read a seller personal listing');
update public.used_listings set title='Changed by another member' where id='39000000-0000-0000-0000-000000000101';
reset role;
select is((select title from public.used_listings where id='39000000-0000-0000-0000-000000000101'),'Camera for sale','another member cannot edit a seller personal listing');
set local role authenticated;
select set_config('request.jwt.claim.sub','39000000-0000-0000-0000-000000000003',true);
select throws_ok($$select public.expire_used_listings()$$,'42501',null,'unprivileged member cannot trigger marketplace-wide expiration');

select set_config('request.jwt.claim.sub','39000000-0000-0000-0000-000000000004',true);
select is(public.review_used_listing('39000000-0000-0000-0000-000000000101','published',null,false),true,'authorized staff can approve a personal listing');
select is((select status from public.used_listings where id='39000000-0000-0000-0000-000000000101'),'published','approved listing becomes public');
select ok((select count(*)=1 from public.used_listing_status_history where listing_id='39000000-0000-0000-0000-000000000101' and new_status='published'),'moderation status changes are audited');
select is((select email from public.get_used_listing_owner('39000000-0000-0000-0000-000000000001')),'used-seller@example.test','authorized market staff can inspect listing owner details');

set local role anon;
select is((select count(*)::int from public.used_listings where id='39000000-0000-0000-0000-000000000101'),1,'visitors can see published listings');
select is((select contact_phone from public.used_listings where id='39000000-0000-0000-0000-000000000101'),'+201001234567','published listing shows its explicitly provided contact number');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','39000000-0000-0000-0000-000000000002',true);
select lives_ok($$select public.create_used_listing_inquiry('39000000-0000-0000-0000-000000000101','Is the camera still available?')$$,'a different signed-in member can contact the seller');
select is((select count(*)::int from public.used_listing_messages m join public.used_listing_inquiries i on i.id=m.inquiry_id where i.buyer_id=auth.uid()),1,'the initial inquiry is stored as a real message');
select set_config('request.jwt.claim.sub','39000000-0000-0000-0000-000000000003',true);
select is((select count(*)::int from public.used_listing_inquiries),0,'unrelated users cannot read inquiry threads');
select is((select count(*)::int from public.used_listing_messages),0,'unrelated users cannot read private messages');
select * from finish();
rollback;
