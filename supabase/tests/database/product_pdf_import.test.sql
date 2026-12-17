begin;
select plan(17);
select ok((select relrowsecurity from pg_class where oid='public.product_import_jobs'::regclass),'import history has RLS enabled');
select ok(has_table_privilege('authenticated','public.product_import_jobs','select'),'authenticated users can read scoped history');
select ok(not has_table_privilege('authenticated','public.product_import_jobs','insert'),'clients cannot forge import history');
select ok(has_function_privilege('authenticated','public.import_vendor_products(jsonb,text,text)','execute'),'merchant import RPC is callable through authenticated session');
select ok(not has_function_privilege('anon','public.import_vendor_products(jsonb,text,text)','execute'),'anonymous callers cannot import products');
select ok(has_function_privilege('authenticated','public.admin_bulk_delete_products(uuid[],boolean)','execute'),'authenticated catalog staff can call the secured bulk deletion RPC');
select ok(not has_function_privilege('anon','public.admin_bulk_delete_products(uuid[],boolean)','execute'),'anonymous callers cannot bulk delete products');
select ok(
  position('has_staff_permission' in pg_get_functiondef('public.admin_bulk_delete_products(uuid[],boolean)'::regprocedure))>0
  and position('super_admin' in pg_get_functiondef('public.admin_bulk_delete_products(uuid[],boolean)'::regprocedure))>0
  and position('public.order_items' in pg_get_functiondef('public.admin_bulk_delete_products(uuid[],boolean)'::regprocedure))>0
  and position('public.coupons' in pg_get_functiondef('public.admin_bulk_delete_products(uuid[],boolean)'::regprocedure))>0,
  'bulk deletion checks catalog permission, restricts delete-all to owner, and preserves order and coupon references'
);
select ok(has_function_privilege('authenticated','public.admin_bulk_delete_orders(uuid[],boolean)','execute'),'only authenticated sessions can invoke the protected bulk order deletion RPC');
select ok(not has_function_privilege('anon','public.admin_bulk_delete_orders(uuid[],boolean)','execute'),'anonymous callers cannot bulk delete orders');
select ok(has_function_privilege('authenticated','public.admin_bulk_delete_payments(uuid[],boolean)','execute'),'authenticated sessions can invoke the protected bulk payment deletion RPC');
select ok(not has_function_privilege('anon','public.admin_bulk_delete_payments(uuid[],boolean)','execute'),'anonymous callers cannot bulk delete payments');
select ok(
  position('public.admin_delete_order' in pg_get_functiondef('public.admin_bulk_delete_orders(uuid[],boolean)'::regprocedure))>0
  and position('super_admin' in pg_get_functiondef('public.admin_bulk_delete_orders(uuid[],boolean)'::regprocedure))>0
  and position('public.admin_bulk_delete_orders' in pg_get_functiondef('public.admin_bulk_delete_payments(uuid[],boolean)'::regprocedure))>0,
  'bulk order and payment deletion reuse the guarded single-order deletion path'
);
set local role authenticated;
select set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000001',true);
select throws_ok($$select * from public.import_vendor_products('[{"name":"Spoof","price":"1","stock_quantity":"1","category_id":"","vendor_product_category_id":""}]'::jsonb,'skip','test.pdf')$$,'42501',null,'a customer cannot import into a merchant store');
select throws_ok($$select public.admin_bulk_delete_products(null,true)$$,'42501',null,'a customer cannot bulk delete products');
select throws_ok($$select public.admin_bulk_delete_orders(null,true)$$,'42501',null,'a customer cannot bulk delete orders');
select throws_ok($$select public.admin_bulk_delete_payments(null,true)$$,'42501',null,'a customer cannot bulk delete payments');
reset role;
select * from finish();
rollback;
