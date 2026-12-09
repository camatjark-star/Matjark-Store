alter type public.payment_method add value if not exists 'vodafone_cash';
alter type public.payment_method add value if not exists 'instapay';

alter table public.delivery_zones
  add column if not exists free_shipping_minimum numeric(12,2),
  add column if not exists eta_days_min smallint,
  add column if not exists eta_days_max smallint,
  add column if not exists max_orders_per_day integer;

alter table public.delivery_zones
  add constraint delivery_zones_nonnegative_fees check (fee >= 0 and min_order_amount >= 0 and (free_shipping_minimum is null or free_shipping_minimum >= 0)) not valid;
alter table public.delivery_zones
  add constraint delivery_zones_eta_range check ((eta_days_min is null and eta_days_max is null) or (eta_days_min >= 0 and eta_days_max >= eta_days_min)) not valid;

insert into public.app_settings(key,value) values
  ('general.app_name', '"متجرك"'::jsonb),
  ('general.description', '"سوق يجمعك بالمتاجر المحلية في مكان واحد"'::jsonb),
  ('general.logo_url', '"/brand/logo-full.png"'::jsonb),
  ('general.icon_url', '"/icons/icon-192x192.png"'::jsonb),
  ('general.email', '""'::jsonb),
  ('general.phone', '""'::jsonb),
  ('general.whatsapp', '""'::jsonb),
  ('general.address', '""'::jsonb),
  ('general.currency', '"EGP"'::jsonb),
  ('general.language', '"ar"'::jsonb),
  ('general.timezone', '"Africa/Cairo"'::jsonb),
  ('store.customer_registration', 'true'::jsonb),
  ('store.merchant_registration', 'true'::jsonb),
  ('store.merchant_applications', 'true'::jsonb),
  ('store.product_auto_publish', 'false'::jsonb),
  ('store.featured_products', 'true'::jsonb),
  ('orders.minimum_order_amount', '0'::jsonb),
  ('orders.allow_cancellation', 'true'::jsonb),
  ('orders.require_confirmation', 'true'::jsonb),
  ('orders.multi_store_checkout', 'true'::jsonb),
  ('orders.return_policy', '""'::jsonb),
  ('orders.invoice_prefix', '"INV"'::jsonb),
  ('payments.cash.enabled', 'true'::jsonb),
  ('payments.cash.display_name', '"الدفع عند الاستلام"'::jsonb),
  ('payments.cash.description', '""'::jsonb),
  ('payments.cash.account', '""'::jsonb),
  ('payments.cash.account_name', '""'::jsonb),
  ('payments.cash.instructions', '"ادفع قيمة الطلب عند الاستلام"'::jsonb),
  ('payments.cash.qr_url', '""'::jsonb),
  ('payments.cash.sort_order', '1'::jsonb),
  ('payments.vodafone_cash.enabled', 'false'::jsonb),
  ('payments.vodafone_cash.display_name', '"Vodafone Cash"'::jsonb),
  ('payments.vodafone_cash.description', '""'::jsonb),
  ('payments.vodafone_cash.account', '""'::jsonb),
  ('payments.vodafone_cash.account_name', '""'::jsonb),
  ('payments.vodafone_cash.instructions', '""'::jsonb),
  ('payments.vodafone_cash.qr_url', '""'::jsonb),
  ('payments.vodafone_cash.sort_order', '2'::jsonb),
  ('payments.instapay.enabled', 'false'::jsonb),
  ('payments.instapay.display_name', '"InstaPay"'::jsonb),
  ('payments.instapay.description', '""'::jsonb),
  ('payments.instapay.account', '""'::jsonb),
  ('payments.instapay.account_name', '""'::jsonb),
  ('payments.instapay.instructions', '""'::jsonb),
  ('payments.instapay.qr_url', '""'::jsonb),
  ('payments.instapay.sort_order', '3'::jsonb),
  ('shipping.enabled', 'true'::jsonb),
  ('shipping.default_fee', '30'::jsonb),
  ('shipping.free_shipping_enabled', 'true'::jsonb),
  ('shipping.free_shipping_minimum', '500'::jsonb),
  ('shipping.eta_days_min', '1'::jsonb),
  ('shipping.eta_days_max', '4'::jsonb),
  ('shipping.max_orders_per_day', '0'::jsonb),
  ('shipping.paid_by', '"customer"'::jsonb),
  ('commissions.platform_rate', '0'::jsonb),
  ('commissions.calculation_basis', '"delivered_subtotal"'::jsonb),
  ('commissions.settlement_cycle', '"weekly"'::jsonb),
  ('notifications.enabled', 'true'::jsonb),
  ('notifications.customer_orders', 'true'::jsonb),
  ('notifications.merchant_orders', 'true'::jsonb),
  ('notifications.payment_updates', 'true'::jsonb),
  ('seo.title', '"متجرك | Matjark"'::jsonb),
  ('seo.description', '"تسوق من المتاجر المحلية في مكان واحد"'::jsonb),
  ('seo.og_image', '"/images/branding/social-preview.png"'::jsonb),
  ('seo.keywords', '"متاجر، منتجات، تسوق"'::jsonb),
  ('seo.indexing', 'true'::jsonb),
  ('contact.phone', '""'::jsonb),
  ('contact.whatsapp', '""'::jsonb),
  ('contact.email', '""'::jsonb),
  ('contact.facebook', '""'::jsonb),
  ('contact.instagram', '""'::jsonb),
  ('contact.tiktok', '""'::jsonb),
  ('contact.address', '""'::jsonb),
  ('contact.working_hours', '""'::jsonb)
on conflict (key) do nothing;

create or replace function public.create_invoice_for_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.invoices(order_id,total_amount)
  values(new.id,new.total_amount)
  on conflict (order_id) do nothing;
  return new;
end;
$$;

drop trigger if exists trg_create_invoice_for_order on public.orders;
create trigger trg_create_invoice_for_order
after insert on public.orders
for each row execute function public.create_invoice_for_order();

create or replace function public.get_public_checkout_settings()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'minimum_order_amount', coalesce((select value from public.app_settings where key='orders.minimum_order_amount'), '0'::jsonb),
    'shipping_enabled', coalesce((select value from public.app_settings where key='shipping.enabled'), 'true'::jsonb),
    'default_delivery_fee', coalesce((select value from public.app_settings where key='shipping.default_fee'), '0'::jsonb),
    'free_shipping_enabled', coalesce((select value from public.app_settings where key='shipping.free_shipping_enabled'), 'false'::jsonb),
    'free_shipping_minimum', coalesce((select value from public.app_settings where key='shipping.free_shipping_minimum'), '0'::jsonb),
    'methods', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', method.id,
        'label', coalesce((select value #>> '{}' from public.app_settings where key='payments.'||method.id||'.display_name'), method.fallback),
        'description', coalesce((select value #>> '{}' from public.app_settings where key='payments.'||method.id||'.description'), ''),
        'account', coalesce((select value #>> '{}' from public.app_settings where key='payments.'||method.id||'.account'), ''),
        'account_name', coalesce((select value #>> '{}' from public.app_settings where key='payments.'||method.id||'.account_name'), ''),
        'instructions', coalesce((select value #>> '{}' from public.app_settings where key='payments.'||method.id||'.instructions'), ''),
        'qr_url', coalesce((select value #>> '{}' from public.app_settings where key='payments.'||method.id||'.qr_url'), ''),
        'sort_order', coalesce((select (value #>> '{}')::int from public.app_settings where key='payments.'||method.id||'.sort_order'), method.ordinality::int)
      ) order by coalesce((select (value #>> '{}')::int from public.app_settings where key='payments.'||method.id||'.sort_order'), method.ordinality::int))
      from (values
        ('cash', 'الدفع عند الاستلام', 1),
        ('vodafone_cash', 'Vodafone Cash', 2),
        ('instapay', 'InstaPay', 3)
      ) as method(id,fallback,ordinality)
      where coalesce((select (value #>> '{}')::boolean from public.app_settings where key='payments.'||method.id||'.enabled'), method.id='cash')
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.get_public_checkout_settings() from public;
grant execute on function public.get_public_checkout_settings() to anon, authenticated;
