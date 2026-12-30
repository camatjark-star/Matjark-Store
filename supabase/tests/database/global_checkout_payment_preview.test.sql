begin;
select plan(9);

select ok(to_regprocedure('public.get_global_checkout_payment_preview()') is not null,
  'global checkout exposes the shipping and payment preview RPC');
select ok(has_function_privilege('authenticated','public.get_global_checkout_payment_preview()','execute')
  and not has_function_privilege('anon','public.get_global_checkout_payment_preview()','execute'),
  'only authenticated customers can read their own global checkout preview');

insert into auth.users(
  id,aud,role,email,encrypted_password,email_confirmed_at,raw_user_meta_data,
  created_at,updated_at,is_sso_user,is_anonymous
) values(
  '93000000-0000-4000-8000-000000000001','authenticated','authenticated',
  'global-preview-customer@example.test','test',now(),'{}'::jsonb,
  now(),now(),false,false
);
insert into public.profiles(id,email,full_name,role,is_active)
values(
  '93000000-0000-4000-8000-000000000001','global-preview-customer@example.test',
  'Global Preview Customer','customer',true
)
on conflict(id) do update set role='customer',is_active=true;

insert into public.categories(id,name,slug,is_active)
values(
  '93000000-0000-4000-8000-000000000011',
  '{"ar":"تصنيف معاينة الشحن","en":"Shipping Preview"}'::jsonb,
  'global-shipping-preview-test',true
);

insert into public.global_dropship_suppliers(
  id,provider_id,external_supplier_id,display_name,source_country,status
) values
  ('93000000-0000-4000-8000-000000000021','alibaba','preview-us','Preview US Supplier','US','active'),
  ('93000000-0000-4000-8000-000000000022','alibaba','preview-cn','Preview CN Supplier','US','active');

insert into public.products(
  id,vendor_id,category_id,name,description,images,sku,price,tax_rate,stock_quantity,
  is_available,slug,catalog_scope,global_eta_days_min,global_eta_days_max
) values
  ('93000000-0000-4000-8000-000000000031',null,'93000000-0000-4000-8000-000000000011',
    '{"ar":"منتج شحن أول","en":"First shipping product"}'::jsonb,'{}'::jsonb,
    '["https://example.test/first.webp"]'::jsonb,'GLOBAL-PREVIEW-1',100,10,10,
    true,'global-shipping-preview-first','global',5,10),
  ('93000000-0000-4000-8000-000000000032',null,'93000000-0000-4000-8000-000000000011',
    '{"ar":"منتج شحن ثان","en":"Second shipping product"}'::jsonb,'{}'::jsonb,
    '["https://example.test/second.webp"]'::jsonb,'GLOBAL-PREVIEW-2',80,5,5,
    true,'global-shipping-preview-second','global',5,10);

insert into public.global_product_sources(
  product_id,provider_id,supplier_id,external_product_id,source_status,
  supplier_currency,supplier_cost,international_shipping_cost,fx_rate,landed_cost_snapshot,
  sale_price_snapshot,source_variants,synced_stock,approved_at
) values
  ('93000000-0000-4000-8000-000000000031','alibaba','93000000-0000-4000-8000-000000000021',
    'preview-global-1','published','USD',50,10,30,100,100,'[]'::jsonb,10,now()),
  ('93000000-0000-4000-8000-000000000032','alibaba','93000000-0000-4000-8000-000000000022',
    'preview-global-2','published','USD',20,50,20,70,100,
    '[{"source_cost_snapshot":{"shipping":2,"fx_rate":40,"warehouse_country":"CN"}}]'::jsonb,
    5,now());

insert into public.product_variants(
  id,product_id,name,price_delta,stock_quantity,is_available,is_default,sort_order
) values(
  '93000000-0000-4000-8000-000000000041','93000000-0000-4000-8000-000000000032',
  '{"ar":"الاختيار الأول","en":"First option"}'::jsonb,20,5,true,true,0
);

insert into public.carts(id,user_id,vendor_id)
values('93000000-0000-4000-8000-000000000051','93000000-0000-4000-8000-000000000001',null);
insert into public.cart_items(id,cart_id,product_id,variant_id,quantity,unit_price)
values
  ('93000000-0000-4000-8000-000000000061','93000000-0000-4000-8000-000000000051',
    '93000000-0000-4000-8000-000000000031',null,2,100),
  ('93000000-0000-4000-8000-000000000062','93000000-0000-4000-8000-000000000051',
    '93000000-0000-4000-8000-000000000032','93000000-0000-4000-8000-000000000041',1,100);

insert into public.app_settings(key,value)
values
  ('global_shipping.customer_charge_rate_percent','70'::jsonb),
  ('global_shipping.cod_deposit.rate_percent','50'::jsonb)
on conflict(key) do update set value=excluded.value;

set local role authenticated;
select set_config('request.jwt.claim.sub','93000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims',
  '{"sub":"93000000-0000-4000-8000-000000000001","role":"authenticated"}',true);

select is((public.get_global_checkout_payment_preview()->>'has_global_items')::boolean,true,
  'global products in the signed-in customer cart are detected');
select is((public.get_global_checkout_payment_preview()->>'product_amount_egp')::numeric,300::numeric,
  'product totals include the selected option price');
select is((public.get_global_checkout_payment_preview()->>'tax_amount_egp')::numeric,25::numeric,
  'tax is included in the global payment preview');
select is((public.get_global_checkout_payment_preview()->>'international_shipping_egp')::numeric,476::numeric,
  'international shipping uses each selected variant cost and groups by origin');
select is((public.get_global_checkout_payment_preview()->>'cod_deposit_egp')::numeric,238::numeric,
  'COD deposit is calculated from international shipping only');
select is((public.get_global_checkout_payment_preview()->>'cod_due_at_delivery_egp')::numeric,563::numeric,
  'COD balance includes products, tax, and the remaining international shipping');
select is((public.get_global_checkout_payment_preview()->>'prepaid_due_now_egp')::numeric,801::numeric,
  'prepaid total includes products, tax, and international shipping');

reset role;
select * from finish();
rollback;
