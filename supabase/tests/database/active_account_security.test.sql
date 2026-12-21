begin;
select plan(49);

select ok(
  position('p.is_active' in pg_get_functiondef('public.is_active_account()'::regprocedure)) > 0,
  'private account data access can query current account activity'
);

select ok(
  position('p.is_active' in pg_get_functiondef('public.owns_vendor(uuid)'::regprocedure)) > 0,
  'merchant ownership requires an active profile'
);

select ok(
  position('p.is_active' in pg_get_functiondef('public.current_app_role()'::regprocedure)) > 0,
  'inactive profiles resolve to the guest database role'
);

select ok(
  position('current_app_role' in pg_get_functiondef('public.is_admin()'::regprocedure)) > 0,
  'admin authorization delegates to the active-aware role function'
);

select ok(
  position('new.is_active' in pg_get_functiondef('public.protect_profile_role()'::regprocedure)) > 0
    and position('actor_role' in pg_get_functiondef('public.protect_profile_role()'::regprocedure)) > 0,
  'profile trigger prevents self-reactivation and restricts account suspension'
);

select ok(
  position('super_admin' in pg_get_functiondef('public.protect_profile_role()'::regprocedure)) > 0
    and position('old.role' in pg_get_functiondef('public.protect_profile_role()'::regprocedure)) > 0,
  'profile role changes are reserved for the owner and protect owner accounts'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vendors'
      and policyname = 'vendors_update_owner_or_admin'
      and coalesce(qual, '') like '%owns_vendor%'
      and coalesce(with_check, '') like '%owns_vendor%'
  ),
  'vendor updates use active merchant ownership checks'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'vendors'
      and policyname = 'vendors_insert_owner_pending'
      and coalesce(with_check, '') like '%is_active%'
  ),
  'merchant self-registration requires an active profile'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'storage_private_owner_read'
      and coalesce(qual, '') like '%is_active%'
  ),
  'legacy private Storage reads enforce activity for verification documents'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'storage' and tablename = 'objects'
      and policyname = 'storage_owner_update_delete'
      and coalesce(qual, '') like '%is_active%'
      and coalesce(with_check, '') like '%is_active%'
  ),
  'legacy Storage update policies enforce activity for verification documents'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'orders'
      and policyname = 'orders_related_read'
      and coalesce(qual, '') like '%is_active_account%'
  ),
  'customer order reads require an active account'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'parent_orders'
      and policyname = 'parent_orders_related_read'
      and coalesce(qual, '') like '%is_active_account%'
  ),
  'customer parent-order reads require an active account'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'notifications'
      and policyname = 'notifications_owner'
      and coalesce(qual, '') like '%is_active_account%'
      and coalesce(with_check, '') like '%is_active_account%'
  ),
  'inactive accounts cannot read or mutate their notification inbox'
);

select ok(
  exists (
    select 1 from pg_policies
    where schemaname = 'public' and tablename = 'profiles'
      and policyname = 'profiles_select_own_or_admin'
      and coalesce(qual, '') like '%is_active_account%'
  ),
  'inactive accounts cannot read their profile through the data API'
);

select ok(
  not has_function_privilege('anon', 'public.create_parent_order(uuid,text)', 'EXECUTE')
    and not has_function_privilege('authenticated', 'public.create_parent_order(uuid,text)', 'EXECUTE'),
  'legacy checkout without an operation key is disabled for authenticated clients'
);

select ok(
  to_regprocedure('public.create_parent_order_with_options(uuid,text,text)') is null
    and has_function_privilege('authenticated', 'public.create_parent_order_with_options(uuid,text,text,text)', 'EXECUTE')
    and has_function_privilege('authenticated', 'public.create_parent_order(uuid,text,text,text)', 'EXECUTE'),
  'authenticated checkout uses a required server idempotency key'
);

select ok(
  not has_function_privilege('anon', 'public.create_parent_order_with_options(uuid,text,text,text)', 'EXECUTE')
    and not has_function_privilege('anon', 'public.create_parent_order(uuid,text,text,text)', 'EXECUTE'),
  'keyed checkout RPCs cannot be invoked anonymously'
);

select ok(
  position('current_app_role()' in pg_get_functiondef('public.review_payment_refund(uuid,text,text,text)'::regprocedure)) > 0
    and position('super_admin' in pg_get_functiondef('public.review_payment_refund(uuid,text,text,text)'::regprocedure)) > 0,
  'payment refunds are restricted to the active application owner in the database'
);

select ok(
  position('delivered' in pg_get_functiondef('public.get_best_selling_products(integer)'::regprocedure)) > 0,
  'public best-seller counts include only fulfilled orders'
);

select ok(
  position('v_parent_tax:=v_parent_tax+v_vendor.tax' in pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure)) > 0
    and position('as allocated_tax' in pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure)) > 0,
  'checkout reconciles invoice-line tax rounding with vendor and parent order totals'
);

select ok(
  exists (
    select 1 from pg_attribute
    where attrelid = 'public.products'::regclass and attname = 'is_featured' and not attisdropped
  ),
  'products have a persisted featured flag'
);

select ok(
  exists (
    select 1 from pg_trigger
    where tgrelid = 'public.products'::regclass and tgname = 'guard_product_featured_flag' and not tgisinternal
  ) and position('public.has_staff_permission' in pg_get_functiondef('public.guard_product_featured_flag()'::regprocedure)) > 0,
  'only administrators may insert or change a featured product flag'
);

select ok(
  position('staff_permissions_enforced' in pg_get_functiondef('public.is_admin()'::regprocedure)) > 0,
  'restricted staff accounts do not inherit full administrator database policies'
);

select ok(
  position('staff_permission_grants' in pg_get_functiondef('public.has_staff_permission(text)'::regprocedure)) > 0
    and position('catalog.manage' in pg_get_functiondef('public.has_staff_permission(text)'::regprocedure)) > 0,
  'staff permission checks use the owner-managed grant table'
);

select ok(
  position('super_admin' in pg_get_functiondef('public.set_staff_permissions(uuid,boolean,text[])'::regprocedure)) > 0
    and not has_function_privilege('anon', 'public.set_staff_permissions(uuid,boolean,text[])', 'EXECUTE'),
  'only authenticated application owners can configure staff grants'
);

select ok(
  exists (select 1 from pg_policies where schemaname='public' and tablename='products' and policyname='products_staff_catalog_manage')
    and exists (select 1 from pg_policies where schemaname='public' and tablename='categories' and policyname='categories_staff_catalog_manage'),
  'catalog staff grants have matching product and category row policies'
);

select ok(
  exists (select 1 from pg_policies where schemaname='public' and tablename='orders' and policyname='orders_staff_manage_update')
    and position('Scoped order managers may only change order status' in pg_get_functiondef('public.enforce_order_workflow()'::regprocedure)) > 0,
  'order staff grants allow workflow changes while protecting financial columns'
);
select ok(
  exists(select 1 from pg_constraint c where c.conrelid='public.staff_permission_grants'::regclass and c.conname='staff_permission_grants_permission_key_check' and pg_get_constraintdef(c.oid) like '%inventory.manage%'),
  'staff grant constraint includes the additionally supported administrative scopes'
);

select ok(
  exists(select 1 from pg_policies where schemaname='public' and tablename='delivery_zones' and policyname='delivery_zones_staff_shipping_manage')
    and exists(select 1 from pg_policies where schemaname='public' and tablename='banners' and policyname='banners_staff_marketing_manage')
    and exists(select 1 from pg_policies where schemaname='public' and tablename='coupons' and policyname='coupons_staff_marketing_manage'),
  'shipping and marketing staff scopes have corresponding row policies'
);

select ok(
  position('Inventory managers may only change stock quantity' in pg_get_functiondef('public.enforce_inventory_staff_scope()'::regprocedure)) > 0
    and position('has_staff_permission' in pg_get_functiondef('public.adjust_product_inventory(uuid,integer,text)'::regprocedure)) > 0,
  'inventory staff can adjust stock but cannot edit product metadata through the API'
);

select ok(
  position('reports.view' in pg_get_functiondef('public.get_admin_dashboard_summary(timestamp with time zone,timestamp with time zone)'::regprocedure)) > 0
    and position('reports.view' in pg_get_functiondef('public.get_admin_sales_series(timestamp with time zone,timestamp with time zone)'::regprocedure)) > 0,
  'report RPCs require the explicit report permission'
);
select ok(
  exists(select 1 from pg_policies where schemaname='public' and tablename='payments' and policyname='payments_related_read' and coalesce(qual,'') like '%has_staff_permission%'),
  'payment rows are visible only through the scoped payment review policy'
);

select ok(
  position('has_staff_permission' in pg_get_functiondef('public.review_payment(uuid,public.payment_status,text,text,text)'::regprocedure)) > 0
    and position('payment_review_rpc' in pg_get_functiondef('public.review_payment(uuid,public.payment_status,text,text,text)'::regprocedure)) > 0,
  'payment approval and rejection use the authorized review workflow'
);

select ok(
  position('matjark.payment_review_rpc' in pg_get_functiondef('public.enforce_order_workflow()'::regprocedure)) > 0
    and position('Payment status can only be changed by an authorized payment review' in pg_get_functiondef('public.enforce_order_workflow()'::regprocedure)) > 0,
  'payment status cannot be changed directly outside the review RPC'
);

select ok(
  position('payments.manage' in pg_get_functiondef('public.get_admin_payments_page(text,integer,integer)'::regprocedure)) > 0
    and position('raw_response' in pg_get_functiondef('public.get_admin_payments_page(text,integer,integer)'::regprocedure)) > 0
    and has_function_privilege('authenticated','public.get_admin_payments_page(text,integer,integer)','EXECUTE')
    and not has_function_privilege('anon','public.get_admin_payments_page(text,integer,integer)','EXECUTE'),
  'payment staff page uses a permission-checked RPC with a curated order projection'
);

select ok(
  exists(select 1 from pg_constraint c where c.conrelid='public.staff_permission_grants'::regclass and c.conname='staff_permission_grants_permission_key_check' and pg_get_constraintdef(c.oid) like '%stores.manage%')
    and position('stores.manage' in pg_get_functiondef('public.set_staff_permissions(uuid,boolean,text[])'::regprocedure)) > 0,
  'store operators can receive an owner-managed scoped grant'
);

select ok(
  exists(select 1 from pg_policies where schemaname='public' and tablename='vendors' and policyname='vendors_staff_operational_read')
    and exists(select 1 from pg_policies where schemaname='public' and tablename='vendors' and policyname='vendors_staff_operational_update'),
  'store staff row policies limit access to approved vendor records'
);

select ok(
  position('owner_id' in pg_get_functiondef('public.enforce_scoped_store_fields()'::regprocedure)) = 0
    and position('public.is_admin()' in pg_get_functiondef('public.protect_vendor_approval()'::regprocedure)) > 0,
  'store staff field guard leaves owner transfer and approval to the protected workflow'
);

select ok(
  position('stores.manage' in pg_get_functiondef('public.set_vendor_categories(uuid,uuid[])'::regprocedure)) > 0
    and position('stores.manage' in pg_get_functiondef('public.get_admin_vendor_summary()'::regprocedure)) > 0,
  'store category assignment and approved-store summary require store management permission'
);

select ok(
  position('store-media' in coalesce((select with_check from pg_policies where schemaname='storage' and tablename='objects' and policyname='storage_store_media_upload'),'')) > 0
    and position('stores.manage' in coalesce((select with_check from pg_policies where schemaname='storage' and tablename='objects' and policyname='storage_store_media_upload'),'')) > 0,
  'store management uploads are confined to store media paths'
);

select ok(
  position('new.status is not distinct from old.status' in pg_get_functiondef('public.notify_order_change()'::regprocedure)) > 0,
  'unchanged order statuses do not generate duplicate notifications'
);

select ok(
  position('seo.title' in pg_get_functiondef('public.get_public_seo_settings()'::regprocedure)) > 0
    and position('seo.og_image' in pg_get_functiondef('public.get_public_seo_settings()'::regprocedure)) > 0
    and position('seo.indexing' in pg_get_functiondef('public.get_public_seo_settings()'::regprocedure)) > 0
    and position('payments.' in pg_get_functiondef('public.get_public_seo_settings()'::regprocedure)) = 0,
  'public SEO metadata RPC exposes the SEO allowlist without payment settings'
);

select ok(
  has_function_privilege('anon','public.get_public_seo_settings()','EXECUTE')
    and has_function_privilege('authenticated','public.get_public_seo_settings()','EXECUTE')
    and (select prosecdef and provolatile='s' from pg_proc where oid='public.get_public_seo_settings()'::regprocedure),
  'public SEO metadata is exposed through a stable read-only security-definer RPC'
);

select ok(
  position('under_review' in pg_get_functiondef('public.review_merchant_application(uuid,public.merchant_application_status,text)'::regprocedure)) > 0
    and position('بدأت الإدارة مراجعة طلبك' in pg_get_functiondef('public.review_merchant_application(uuid,public.merchant_application_status,text)'::regprocedure)) > 0
    and position('not approved' in pg_get_functiondef('public.review_merchant_application(uuid,public.merchant_application_status,text)'::regprocedure)) > 0,
  'merchant application review notifications use localized status messages'
);

select ok(
  position('/become-merchant' in pg_get_functiondef('public.review_merchant_application(uuid,public.merchant_application_status,text)'::regprocedure)) > 0
    and position('ملاحظة الإدارة' in pg_get_functiondef('public.review_merchant_application(uuid,public.merchant_application_status,text)'::regprocedure)) > 0
    and position('Application review status and note are unchanged' in pg_get_functiondef('public.review_merchant_application(uuid,public.merchant_application_status,text)'::regprocedure)) > 0,
  'merchant review notifications link to the application and avoid exact duplicate status and note alerts'
);

select ok(
  position('v_order.status not in (''delivered'',''cancelled'')' in pg_get_functiondef('public.review_payment_refund(uuid,text,text,text)'::regprocedure)) > 0
    and position('old.status in (''delivered'',''cancelled'') and new.status=''refunded''' in pg_get_functiondef('public.enforce_order_workflow()'::regprocedure)) > 0
    and position('new.status <> ''refunded''' in pg_get_triggerdef((select oid from pg_trigger where tgname='trg_payment_status_notify'))) > 0,
  'owner refunds support paid cancelled orders and emit a single order-status notification'
);

select ok(
  position('receipt_path is null' in pg_get_functiondef('public.review_payment(uuid,public.payment_status,text,text,text)'::regprocedure)) > 0
    and position('Cancelled or refunded orders cannot be approved as paid' in pg_get_functiondef('public.review_payment(uuid,public.payment_status,text,text,text)'::regprocedure)) > 0,
  'manual transfer approval requires a submitted receipt and rejects cancelled orders'
);

select ok(
  exists(select 1 from storage.buckets where id='payment-receipts' and public=false and file_size_limit=5242880)
    and exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='payment_receipts_customer_insert')
    and exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='payment_receipts_customer_update')
    and exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='payment_receipts_related_read'),
  'payment proof images are stored in a size-limited private bucket with scoped upload and read policies'
);

select ok(
  position('is_active_account' in pg_get_functiondef('public.submit_payment_receipt(uuid,text)'::regprocedure)) > 0
    and position('v_payment.method not in' in pg_get_functiondef('public.submit_payment_receipt(uuid,text)'::regprocedure)) > 0
    and position('receipt file is missing' in lower(pg_get_functiondef('public.submit_payment_receipt(uuid,text)'::regprocedure))) > 0
    and has_function_privilege('authenticated','public.submit_payment_receipt(uuid,text)','EXECUTE')
    and not has_function_privilege('anon','public.submit_payment_receipt(uuid,text)','EXECUTE'),
  'receipt submission checks the active customer, transfer method and uploaded private object'
);

select * from finish();
rollback;
