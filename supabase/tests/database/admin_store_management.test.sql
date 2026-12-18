begin;
select plan(24);

select has_column('public', 'vendors', 'additional_phones', 'vendors can store additional contact numbers');
select has_column('public', 'vendors', 'city', 'vendors can store the locality');
select has_column('public', 'vendors', 'region', 'vendors can store the governorate');
select has_column('public', 'vendors', 'specialization', 'vendors can store their specialization');
select has_column('public', 'vendors', 'social_links', 'vendors can store social links');
select has_column('public', 'vendors', 'settings', 'vendors can store structured settings');

select ok(
  (select relrowsecurity from pg_class where oid = 'public.admin_store_creation_requests'::regclass)
    and not has_table_privilege('authenticated', 'public.admin_store_creation_requests', 'select')
    and not has_table_privilege('authenticated', 'public.admin_store_creation_requests', 'insert'),
  'creation idempotency keys are protected from direct client access'
);

select ok(
  has_function_privilege('authenticated', 'public.search_admin_store_owners(text)', 'execute')
    and not has_function_privilege('anon', 'public.search_admin_store_owners(text)', 'execute')
    and position('stores.manage' in pg_get_functiondef('public.search_admin_store_owners(text)'::regprocedure)) > 0,
  'owner search requires the authenticated store-management permission'
);

select ok(
  (select prosecdef from pg_proc where oid = 'public.get_admin_store_details(uuid)'::regprocedure)
    and position('stores.manage' in pg_get_functiondef('public.get_admin_store_details(uuid)'::regprocedure)) > 0,
  'store detail projection is permission-checked before revealing protected columns'
);

select ok(
  has_function_privilege('authenticated', 'public.create_admin_store(uuid,uuid,jsonb,uuid[])', 'execute')
    and not has_function_privilege('anon', 'public.create_admin_store(uuid,uuid,jsonb,uuid[])', 'execute')
    and position('pg_advisory_xact_lock' in pg_get_functiondef('public.create_admin_store(uuid,uuid,jsonb,uuid[])'::regprocedure)) > 0
    and position('store_created' in pg_get_functiondef('public.create_admin_store(uuid,uuid,jsonb,uuid[])'::regprocedure)) > 0,
  'store creation is atomic, permission-gated, auditable and owner-race protected'
);

select ok(
  position('public.has_staff_permission' in pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure)) > 0
    and position('super_admin' in pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure)) > 0
    and position('store_updated_owner_transferred' in pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure)) > 0
    and position('pg_advisory_xact_lock' in pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure)) > 0,
  'store edits and ownership transfer enforce permissions, lock the target and record an audit event'
);

select ok(
  position('update public.products p' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure))) > 0
    and position('set category_id = v_replacement_category_id' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure))) > 0
    and position('p.vendor_id = p_vendor_id' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure))) > 0
    and position('p.admin_deleted_at is null' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure))) > 0
    and position('update public.orders' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure))) = 0,
  'store category transfers reassign active product categories without changing product or order ownership'
);

select ok(
  position('insert into public.vendor_categories' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure)))
    < position('update public.products p' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure)))
    and position('update public.products p' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure)))
    < position('delete from public.vendor_categories' in lower(pg_get_functiondef('public.update_admin_store_details(uuid,jsonb,uuid[],uuid)'::regprocedure))),
  'destination category links exist before product reassignment and old links are removed afterward'
);

select ok(
  position('p.admin_deleted_at is null' in lower(pg_get_functiondef('public.prevent_removing_used_vendor_category()'::regprocedure))) > 0,
  'archived products do not block removal of a store category link'
);

select ok(
  has_function_privilege('authenticated', 'public.update_admin_store_media(uuid,text,text)', 'execute')
    and not has_function_privilege('anon', 'public.update_admin_store_media(uuid,text,text)', 'execute')
    and has_function_privilege('authenticated', 'public.can_upload_admin_store_media(uuid)', 'execute'),
  'store media changes and uploads are permission-gated'
);

select ok(
  has_function_privilege('authenticated', 'public.set_admin_store_approval(uuid,text,text)', 'execute')
    and not has_function_privilege('anon', 'public.set_admin_store_approval(uuid,text,text)', 'execute')
    and position('super_admin' in pg_get_functiondef('public.set_admin_store_approval(uuid,text,text)'::regprocedure)) > 0,
  'only the application owner can change approval state'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.store_owner_email_change_requests'::regclass)
    and not has_table_privilege('authenticated', 'public.store_owner_email_change_requests', 'select')
    and not has_table_privilege('authenticated', 'public.store_owner_email_change_requests', 'insert'),
  'login email change requests are inaccessible through direct table access'
);

select ok(
  position('super_admin' in pg_get_functiondef('public.request_admin_store_owner_email_change(uuid,text)'::regprocedure)) > 0
    and position('auth.users' in pg_get_functiondef('public.request_admin_store_owner_email_change(uuid,text)'::regprocedure)) > 0
    and position('store_owner_login_email_change_requested' in pg_get_functiondef('public.request_admin_store_owner_email_change(uuid,text)'::regprocedure)) > 0,
  'login email requests check privilege and uniqueness and are audited'
);

select ok(
  has_function_privilege('authenticated', 'public.get_my_pending_store_email_changes()', 'execute')
    and not has_function_privilege('anon', 'public.get_my_pending_store_email_changes()', 'execute')
    and position('auth.uid()' in pg_get_functiondef('public.get_my_pending_store_email_changes()'::regprocedure)) > 0,
  'owners can see only their own unexpired email change requests'
);

select ok(
  has_function_privilege('authenticated', 'public.get_my_store_email_change(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.get_my_store_email_change(uuid)', 'execute')
    and position('auth.uid()' in pg_get_functiondef('public.get_my_store_email_change(uuid)'::regprocedure)) > 0,
  'email verification details are scoped to the current store owner'
);

select ok(
  has_function_privilege('authenticated', 'public.mark_my_store_email_change_sent(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.mark_my_store_email_change_sent(uuid)', 'execute')
    and position('auth.uid()' in pg_get_functiondef('public.mark_my_store_email_change_sent(uuid)'::regprocedure)) > 0,
  'only the owner can advance their email confirmation request'
);

select ok(
  exists(select 1 from pg_trigger where tgname = 'complete_store_owner_email_change' and not tgisinternal)
    and position('store_owner_login_email_changed' in pg_get_functiondef('public.complete_store_owner_email_change()'::regprocedure)) > 0,
  'confirmed Auth email changes complete the request and write an audit event'
);

select ok(
  exists(
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'storage_store_media_upload'
      and coalesce(with_check, '') like '%can_upload_admin_store_media%'
  ),
  'store image uploads are bound to an existing store and store-management authorization'
);

select ok(
  exists(
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'merchant_documents_upload'
      and coalesce(with_check, '') like '%stores.manage%'
  ),
  'private verification documents require store-management permission or ownership'
);

select * from finish();
rollback;
