create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";
do $$ begin
  create type public.user_role as enum ('super_admin','admin','vendor','driver','customer','guest');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.approval_status as enum ('pending','approved','rejected');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.order_status as enum ('pending','accepted','preparing','ready','out_for_delivery','delivered','cancelled','refunded');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.payment_status as enum ('pending','paid','failed','refunded');
exception when duplicate_object then null; end $$;
do $$ begin
  create type public.payment_method as enum ('cash','card','apple_pay','google_pay','stripe','myfatoorah');
exception when duplicate_object then null; end $$;
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  full_name text,
  phone text,
  avatar_url text,
  role public.user_role not null default 'customer',
  preferred_language text not null default 'en' check (preferred_language in ('en','ar')),
  theme_mode text not null default 'system' check (theme_mode in ('light','dark','system')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.categories(id) on delete set null,
  name jsonb not null,
  slug text unique not null,
  image_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.vendors (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  business_name text not null,
  owner_name text not null,
  phone text not null,
  email text not null,
  commercial_register text not null,
  tax_number text not null,
  category_id uuid references public.categories(id),
  store_address text not null,
  latitude numeric(10,7),
  longitude numeric(10,7),
  national_id_front_url text not null,
  national_id_back_url text not null,
  logo_url text,
  banner_url text,
  documents jsonb not null default '[]',
  status public.approval_status not null default 'pending',
  rejection_reason text,
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  rating numeric(3,2) not null default 0,
  is_open boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.vendor_working_hours (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  weekday int not null check (weekday between 0 and 6),
  opens_at time not null,
  closes_at time not null,
  is_closed boolean not null default false,
  unique (vendor_id, weekday)
);
create table if not exists public.delivery_zones (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors(id) on delete cascade,
  name text not null,
  fee numeric(12,2) not null default 0,
  min_order_amount numeric(12,2) not null default 0,
  polygon jsonb not null,
  is_active boolean not null default true
);
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  category_id uuid references public.categories(id),
  name jsonb not null,
  description jsonb not null default '{}',
  images jsonb not null default '[]',
  sku text,
  barcode text,
  price numeric(12,2) not null check (price >= 0),
  discount_price numeric(12,2) check (discount_price >= 0),
  tax_rate numeric(5,2) not null default 0,
  preparation_minutes int not null default 0,
  stock_quantity int not null default 0,
  is_available boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_id, sku)
);
create table if not exists public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  name jsonb not null,
  size text,
  color text,
  sku text,
  barcode text,
  price_delta numeric(12,2) not null default 0,
  stock_quantity int not null default 0,
  is_available boolean not null default true
);
create table if not exists public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  label text not null,
  line1 text not null,
  line2 text,
  city text not null,
  country text not null default 'EG',
  latitude numeric(10,7),
  longitude numeric(10,7),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors(id) on delete cascade,
  code text unique not null,
  discount_type text not null check (discount_type in ('percentage','fixed')),
  discount_value numeric(12,2) not null,
  min_order_amount numeric(12,2) not null default 0,
  max_discount_amount numeric(12,2),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  usage_limit int,
  used_count int not null default 0,
  is_active boolean not null default true
);
create table if not exists public.carts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  coupon_id uuid references public.coupons(id),
  notes text,
  tip_amount numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, vendor_id)
);
create table if not exists public.cart_items (
  id uuid primary key default gen_random_uuid(),
  cart_id uuid not null references public.carts(id) on delete cascade,
  product_id uuid not null references public.products(id),
  variant_id uuid references public.product_variants(id),
  quantity int not null check (quantity > 0),
  unit_price numeric(12,2) not null,
  notes text
);
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null default ('MJ-' || upper(substr(gen_random_uuid()::text, 1, 8))),
  customer_id uuid not null references public.profiles(id),
  vendor_id uuid not null references public.vendors(id),
  driver_id uuid references public.profiles(id),
  address_id uuid references public.addresses(id),
  status public.order_status not null default 'pending',
  payment_method public.payment_method not null default 'cash',
  payment_status public.payment_status not null default 'pending',
  subtotal numeric(12,2) not null default 0,
  service_fee numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  delivery_fee numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  tip_amount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  notes text,
  accepted_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id),
  variant_id uuid references public.product_variants(id),
  product_name jsonb not null,
  quantity int not null check (quantity > 0),
  unit_price numeric(12,2) not null,
  tax_amount numeric(12,2) not null default 0,
  discount_amount numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null
);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  method public.payment_method not null,
  status public.payment_status not null default 'pending',
  provider_reference text,
  amount numeric(12,2) not null,
  currency text not null default 'USD',
  raw_response jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists public.delivery_tracking (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  driver_id uuid not null references public.profiles(id),
  latitude numeric(10,7) not null,
  longitude numeric(10,7) not null,
  heading numeric(6,2),
  speed numeric(6,2),
  created_at timestamptz not null default now()
);
create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  balance numeric(12,2) not null default 0,
  currency text not null default 'USD',
  updated_at timestamptz not null default now()
);
create table if not exists public.wallet_transactions (
  id uuid primary key default gen_random_uuid(),
  wallet_id uuid not null references public.wallets(id) on delete cascade,
  amount numeric(12,2) not null,
  reason text not null,
  order_id uuid references public.orders(id),
  created_at timestamptz not null default now()
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title jsonb not null,
  body jsonb not null,
  data jsonb not null default '{}',
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  invoice_number text unique not null default ('INV-' || upper(substr(gen_random_uuid()::text, 1, 10))),
  total_amount numeric(12,2) not null,
  pdf_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  created_by uuid references public.profiles(id),
  report_type text not null,
  title text not null,
  payload jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create table if not exists public.printer_settings (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null unique references public.vendors(id) on delete cascade,
  connection_type text not null check (connection_type in ('bluetooth','wifi','usb')),
  device_name text,
  host text,
  port int,
  paper_width_mm int not null default 80,
  print_logo boolean not null default true,
  footer jsonb not null default '{"en":"Thank you","ar":"شكرا لكم"}'
);
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid references public.profiles(id),
  updated_at timestamptz not null default now()
);
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  metadata jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_vendors_status on public.vendors(status);
create index if not exists idx_products_vendor on public.products(vendor_id);
create index if not exists idx_orders_customer on public.orders(customer_id);
create index if not exists idx_orders_vendor on public.orders(vendor_id);
create index if not exists idx_orders_driver on public.orders(driver_id);
create index if not exists idx_notifications_user on public.notifications(user_id, is_read);
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;
create or replace function public.current_app_role()
returns public.user_role language sql stable as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'guest'::public.user_role);
$$;
create or replace function public.is_admin()
returns boolean language sql stable as $$
  select public.current_app_role() in ('super_admin','admin');
$$;
create or replace function public.owns_vendor(target_vendor uuid)
returns boolean language sql stable as $$
  select exists (
    select 1 from public.vendors
    where id = target_vendor and owner_id = auth.uid() and status = 'approved'
  );
$$;
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, full_name, role)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.email),
    case when lower(new.email) = 'ca.markode@gmail.com' then 'super_admin'::public.user_role else 'customer'::public.user_role end
  )
  on conflict (id) do update set
    email = excluded.email,
    role = case when lower(excluded.email) = 'ca.markode@gmail.com' then 'super_admin'::public.user_role else public.profiles.role end;

  insert into public.wallets (user_id) values (new.id) on conflict (user_id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert or update of email on auth.users
for each row execute function public.handle_new_user();
create or replace function public.notify_order_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.notifications (user_id, title, body, data)
  values
    (new.customer_id, '{"en":"Order updated","ar":"تم تحديث الطلب"}', jsonb_build_object('en', 'Status: ' || new.status, 'ar', 'الحالة: ' || new.status), jsonb_build_object('order_id', new.id)),
    ((select owner_id from public.vendors where id = new.vendor_id), '{"en":"Order updated","ar":"تم تحديث الطلب"}', jsonb_build_object('en', 'Status: ' || new.status, 'ar', 'الحالة: ' || new.status), jsonb_build_object('order_id', new.id));
  if new.driver_id is not null then
    insert into public.notifications (user_id, title, body, data)
    values (new.driver_id, '{"en":"Delivery updated","ar":"تم تحديث التوصيل"}', jsonb_build_object('en', 'Order ' || new.status, 'ar', 'الطلب ' || new.status), jsonb_build_object('order_id', new.id));
  end if;
  return new;
end;
$$;
drop trigger if exists trg_order_status_notify on public.orders;
create trigger trg_order_status_notify
after insert or update of status on public.orders
for each row execute function public.notify_order_change();
do $$ declare r record;
begin
  for r in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table public.%I enable row level security', r.tablename);
  end loop;
end $$;
create policy "profiles_select_own_or_admin" on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy "profiles_update_own_or_admin" on public.profiles for update using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy "categories_read_all" on public.categories for select using (true);
create policy "categories_admin_write" on public.categories for all using (public.is_admin()) with check (public.is_admin());
create policy "vendors_read_approved_or_related" on public.vendors for select using (status = 'approved' or owner_id = auth.uid() or public.is_admin());
create policy "vendors_insert_owner" on public.vendors for insert with check (owner_id = auth.uid());
create policy "vendors_update_owner_or_admin" on public.vendors for update using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());
create policy "vendor_hours_related" on public.vendor_working_hours for all using (public.is_admin() or public.owns_vendor(vendor_id)) with check (public.is_admin() or public.owns_vendor(vendor_id));
create policy "zones_related" on public.delivery_zones for all using (public.is_admin() or public.owns_vendor(vendor_id)) with check (public.is_admin() or public.owns_vendor(vendor_id));
create policy "products_read_available" on public.products for select using (is_available or public.is_admin() or public.owns_vendor(vendor_id));
create policy "products_vendor_write" on public.products for all using (public.is_admin() or public.owns_vendor(vendor_id)) with check (public.is_admin() or public.owns_vendor(vendor_id));
create policy "variants_product_owner" on public.product_variants for all using (public.is_admin() or exists (select 1 from public.products p where p.id = product_id and public.owns_vendor(p.vendor_id))) with check (public.is_admin() or exists (select 1 from public.products p where p.id = product_id and public.owns_vendor(p.vendor_id)));
create policy "addresses_owner" on public.addresses for all using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy "coupons_read_active" on public.coupons for select using (is_active or public.is_admin() or vendor_id is not null and public.owns_vendor(vendor_id));
create policy "coupons_admin_vendor_write" on public.coupons for all using (public.is_admin() or vendor_id is not null and public.owns_vendor(vendor_id)) with check (public.is_admin() or vendor_id is not null and public.owns_vendor(vendor_id));
create policy "carts_owner" on public.carts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "cart_items_owner" on public.cart_items for all using (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid())) with check (exists (select 1 from public.carts c where c.id = cart_id and c.user_id = auth.uid()));
create policy "orders_related_read" on public.orders for select using (customer_id = auth.uid() or driver_id = auth.uid() or public.is_admin() or public.owns_vendor(vendor_id));
create policy "orders_customer_insert" on public.orders for insert with check (customer_id = auth.uid());
create policy "orders_related_update" on public.orders for update using (driver_id = auth.uid() or public.is_admin() or public.owns_vendor(vendor_id)) with check (driver_id = auth.uid() or public.is_admin() or public.owns_vendor(vendor_id));
create policy "order_items_related_read" on public.order_items for select using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or o.driver_id = auth.uid() or public.is_admin() or public.owns_vendor(o.vendor_id))));
create policy "order_items_customer_insert" on public.order_items for insert with check (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()));
create policy "payments_related_read" on public.payments for select using (exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or public.is_admin() or public.owns_vendor(o.vendor_id))));
create policy "tracking_related" on public.delivery_tracking for all using (driver_id = auth.uid() or public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid())) with check (driver_id = auth.uid() or public.is_admin());
create policy "wallet_owner" on public.wallets for select using (user_id = auth.uid() or public.is_admin());
create policy "wallet_tx_owner" on public.wallet_transactions for select using (exists (select 1 from public.wallets w where w.id = wallet_id and (w.user_id = auth.uid() or public.is_admin())));
create policy "notifications_owner" on public.notifications for all using (user_id = auth.uid() or public.is_admin()) with check (user_id = auth.uid() or public.is_admin());
create policy "invoices_related" on public.invoices for select using (public.is_admin() or exists (select 1 from public.orders o where o.id = order_id and (o.customer_id = auth.uid() or public.owns_vendor(o.vendor_id))));
create policy "reports_admin" on public.reports for all using (public.is_admin()) with check (public.is_admin());
create policy "printer_vendor" on public.printer_settings for all using (public.is_admin() or public.owns_vendor(vendor_id)) with check (public.is_admin() or public.owns_vendor(vendor_id));
create policy "settings_admin_read" on public.app_settings for select using (public.is_admin());
create policy "settings_super_admin_write" on public.app_settings for all using (public.current_app_role() = 'super_admin') with check (public.current_app_role() = 'super_admin');
create policy "audit_admin_read" on public.audit_logs for select using (public.is_admin());
create policy "audit_insert_authenticated" on public.audit_logs for insert with check (actor_id = auth.uid());
create trigger set_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();
create trigger set_vendors_updated_at before update on public.vendors for each row execute function public.set_updated_at();
create trigger set_products_updated_at before update on public.products for each row execute function public.set_updated_at();
create trigger set_carts_updated_at before update on public.carts for each row execute function public.set_updated_at();
create trigger set_orders_updated_at before update on public.orders for each row execute function public.set_updated_at();
insert into public.categories (name, slug, sort_order) values
  ('{"en":"Restaurants","ar":"مطاعم"}', 'restaurants', 10),
  ('{"en":"Groceries","ar":"بقالة"}', 'groceries', 20),
  ('{"en":"Pharmacies","ar":"صيدليات"}', 'pharmacies', 30),
  ('{"en":"Electronics","ar":"إلكترونيات"}', 'electronics', 40),
  ('{"en":"Fashion","ar":"أزياء"}', 'fashion', 50),
  ('{"en":"Markets","ar":"أسواق"}', 'markets', 60),
  ('{"en":"Flowers","ar":"زهور"}', 'flowers', 70),
  ('{"en":"Pets","ar":"حيوانات أليفة"}', 'pets', 80),
  ('{"en":"Services","ar":"خدمات"}', 'services', 90),
  ('{"en":"Offers","ar":"عروض"}', 'offers', 100)
on conflict (slug) do nothing;
insert into public.app_settings (key, value) values
  ('service_fee_percent', '5'),
  ('tax_percent', '14'),
  ('currency', '"USD"'),
  ('app_name', '{"en":"Matjarek","ar":"متجرك"}'),
  ('maintenance_mode', 'false'),
  ('delivery_fees', '{"base":2.5,"per_km":0.5}'),
  ('invoice_design', '{"paper_width_mm":80,"show_logo":true}'),
  ('notification_settings', '{"orders":true,"vendors":true,"admins":true}')
on conflict (key) do nothing;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('avatars', 'avatars', true, 5242880, array['image/png','image/jpeg','image/webp']),
  ('vendor-documents', 'vendor-documents', false, 20971520, array['image/png','image/jpeg','image/webp','application/pdf']),
  ('store-media', 'store-media', true, 10485760, array['image/png','image/jpeg','image/webp']),
  ('product-media', 'product-media', true, 10485760, array['image/png','image/jpeg','image/webp']),
  ('invoices', 'invoices', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;
create policy "storage_public_media_read" on storage.objects for select
using (bucket_id in ('avatars','store-media','product-media'));
create policy "storage_private_owner_read" on storage.objects for select
using (
  public.is_admin()
  or owner = auth.uid()
  or bucket_id in ('avatars','store-media','product-media')
);
create policy "storage_authenticated_upload" on storage.objects for insert
with check (
  auth.uid() is not null
  and bucket_id in ('avatars','vendor-documents','store-media','product-media','invoices')
);
create policy "storage_owner_update_delete" on storage.objects for update
using (public.is_admin() or owner = auth.uid())
with check (public.is_admin() or owner = auth.uid());
create policy "storage_owner_delete" on storage.objects for delete
using (public.is_admin() or owner = auth.uid());
alter publication supabase_realtime add table public.orders;
alter publication supabase_realtime add table public.notifications;
alter publication supabase_realtime add table public.delivery_tracking;
