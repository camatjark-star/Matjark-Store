-- Schema-only snapshot of the existing Matjark public schema (data is intentionally excluded).
create extension if not exists "pgcrypto";
create extension if not exists "uuid-ossp";
do $$ begin create type public."approval_status" as enum ('pending', 'approved', 'rejected'); exception when duplicate_object then null; end $$;
do $$ begin create type public."merchant_application_status" as enum ('draft', 'pending', 'under_review', 'needs_changes', 'approved', 'rejected'); exception when duplicate_object then null; end $$;
do $$ begin create type public."order_status" as enum ('pending', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled', 'refunded'); exception when duplicate_object then null; end $$;
do $$ begin create type public."payment_method" as enum ('cash', 'card', 'apple_pay', 'google_pay', 'stripe', 'myfatoorah'); exception when duplicate_object then null; end $$;
do $$ begin create type public."payment_status" as enum ('pending', 'paid', 'failed', 'refunded'); exception when duplicate_object then null; end $$;
do $$ begin create type public."user_role" as enum ('super_admin', 'admin', 'vendor', 'driver', 'customer', 'guest'); exception when duplicate_object then null; end $$;

create table if not exists public."addresses" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "label" text not null,
  "line1" text not null,
  "line2" text,
  "city" text not null,
  "country" text default 'EG'::text not null,
  "latitude" numeric(10,7),
  "longitude" numeric(10,7),
  "is_default" boolean default false not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."app_settings" (
  "key" text not null,
  "value" jsonb not null,
  "updated_by" uuid,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."audit_logs" (
  "id" uuid default gen_random_uuid() not null,
  "actor_id" uuid,
  "action" text not null,
  "entity_type" text not null,
  "entity_id" uuid,
  "metadata" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."cart_items" (
  "id" uuid default gen_random_uuid() not null,
  "cart_id" uuid not null,
  "product_id" uuid not null,
  "variant_id" uuid,
  "quantity" integer not null,
  "unit_price" numeric(12,2) not null,
  "notes" text
);

create table if not exists public."carts" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "vendor_id" uuid not null,
  "coupon_id" uuid,
  "notes" text,
  "tip_amount" numeric(12,2) default 0 not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."categories" (
  "id" uuid default gen_random_uuid() not null,
  "parent_id" uuid,
  "name" jsonb not null,
  "slug" text not null,
  "image_url" text,
  "sort_order" integer default 0 not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."coupons" (
  "id" uuid default gen_random_uuid() not null,
  "vendor_id" uuid,
  "code" text not null,
  "discount_type" text not null,
  "discount_value" numeric(12,2) not null,
  "min_order_amount" numeric(12,2) default 0 not null,
  "max_discount_amount" numeric(12,2),
  "starts_at" timestamp with time zone default now() not null,
  "ends_at" timestamp with time zone,
  "usage_limit" integer,
  "used_count" integer default 0 not null,
  "is_active" boolean default true not null
);

create table if not exists public."delivery_tracking" (
  "id" uuid default gen_random_uuid() not null,
  "order_id" uuid not null,
  "driver_id" uuid not null,
  "latitude" numeric(10,7) not null,
  "longitude" numeric(10,7) not null,
  "heading" numeric(6,2),
  "speed" numeric(6,2),
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."delivery_zones" (
  "id" uuid default gen_random_uuid() not null,
  "vendor_id" uuid,
  "name" text not null,
  "fee" numeric(12,2) default 0 not null,
  "min_order_amount" numeric(12,2) default 0 not null,
  "polygon" jsonb not null,
  "is_active" boolean default true not null
);

create table if not exists public."invoices" (
  "id" uuid default gen_random_uuid() not null,
  "order_id" uuid not null,
  "invoice_number" text default ('INV-'::text || upper(substr((gen_random_uuid())::text, 1, 10))) not null,
  "total_amount" numeric(12,2) not null,
  "pdf_url" text,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."merchant_applications" (
  "id" uuid default gen_random_uuid() not null,
  "owner_id" uuid not null,
  "owner_name" text not null,
  "phone" text not null,
  "email" text not null,
  "address" text not null,
  "city" text not null,
  "region" text not null,
  "store_name" text not null,
  "business_name" text not null,
  "description" text default ''::text not null,
  "logo_url" text,
  "cover_url" text,
  "store_address" text not null,
  "contact_phone" text not null,
  "social_links" jsonb default '{}'::jsonb not null,
  "documents" jsonb default '[]'::jsonb not null,
  "status" merchant_application_status default 'draft'::merchant_application_status not null,
  "terms_accepted_at" timestamp with time zone,
  "submitted_at" timestamp with time zone,
  "reviewed_at" timestamp with time zone,
  "reviewed_by" uuid,
  "review_note" text,
  "vendor_id" uuid,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."notifications" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "title" jsonb not null,
  "body" jsonb not null,
  "data" jsonb default '{}'::jsonb not null,
  "is_read" boolean default false not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."order_items" (
  "id" uuid default gen_random_uuid() not null,
  "order_id" uuid not null,
  "product_id" uuid,
  "variant_id" uuid,
  "product_name" jsonb not null,
  "quantity" integer not null,
  "unit_price" numeric(12,2) not null,
  "tax_amount" numeric(12,2) default 0 not null,
  "discount_amount" numeric(12,2) default 0 not null,
  "total_amount" numeric(12,2) not null
);

create table if not exists public."orders" (
  "id" uuid default gen_random_uuid() not null,
  "order_number" text default ('MJ-'::text || upper(substr((gen_random_uuid())::text, 1, 8))) not null,
  "customer_id" uuid not null,
  "vendor_id" uuid not null,
  "driver_id" uuid,
  "address_id" uuid,
  "status" order_status default 'pending'::order_status not null,
  "payment_method" payment_method default 'cash'::payment_method not null,
  "payment_status" payment_status default 'pending'::payment_status not null,
  "subtotal" numeric(12,2) default 0 not null,
  "service_fee" numeric(12,2) default 0 not null,
  "tax_amount" numeric(12,2) default 0 not null,
  "delivery_fee" numeric(12,2) default 0 not null,
  "discount_amount" numeric(12,2) default 0 not null,
  "tip_amount" numeric(12,2) default 0 not null,
  "total_amount" numeric(12,2) default 0 not null,
  "notes" text,
  "accepted_at" timestamp with time zone,
  "delivered_at" timestamp with time zone,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."payments" (
  "id" uuid default gen_random_uuid() not null,
  "order_id" uuid not null,
  "method" payment_method not null,
  "status" payment_status default 'pending'::payment_status not null,
  "provider_reference" text,
  "amount" numeric(12,2) not null,
  "currency" text default 'USD'::text not null,
  "raw_response" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."printer_settings" (
  "id" uuid default gen_random_uuid() not null,
  "vendor_id" uuid not null,
  "connection_type" text not null,
  "device_name" text,
  "host" text,
  "port" integer,
  "paper_width_mm" integer default 80 not null,
  "print_logo" boolean default true not null,
  "footer" jsonb default '{"ar": "شكرا لكم", "en": "Thank you"}'::jsonb not null
);

create table if not exists public."product_variants" (
  "id" uuid default gen_random_uuid() not null,
  "product_id" uuid not null,
  "name" jsonb not null,
  "size" text,
  "color" text,
  "sku" text,
  "barcode" text,
  "price_delta" numeric(12,2) default 0 not null,
  "stock_quantity" integer default 0 not null,
  "is_available" boolean default true not null
);

create table if not exists public."products" (
  "id" uuid default gen_random_uuid() not null,
  "vendor_id" uuid not null,
  "category_id" uuid,
  "name" jsonb not null,
  "description" jsonb default '{}'::jsonb not null,
  "images" jsonb default '[]'::jsonb not null,
  "sku" text,
  "barcode" text,
  "price" numeric(12,2) not null,
  "discount_price" numeric(12,2),
  "tax_rate" numeric(5,2) default 0 not null,
  "preparation_minutes" integer default 0 not null,
  "stock_quantity" integer default 0 not null,
  "is_available" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."profiles" (
  "id" uuid not null,
  "email" text not null,
  "full_name" text,
  "phone" text,
  "avatar_url" text,
  "role" user_role default 'customer'::user_role not null,
  "preferred_language" text default 'en'::text not null,
  "theme_mode" text default 'system'::text not null,
  "is_active" boolean default true not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."reports" (
  "id" uuid default gen_random_uuid() not null,
  "created_by" uuid,
  "report_type" text not null,
  "title" text not null,
  "payload" jsonb default '{}'::jsonb not null,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."vendor_working_hours" (
  "id" uuid default gen_random_uuid() not null,
  "vendor_id" uuid not null,
  "weekday" integer not null,
  "opens_at" time without time zone not null,
  "closes_at" time without time zone not null,
  "is_closed" boolean default false not null
);

create table if not exists public."vendors" (
  "id" uuid default gen_random_uuid() not null,
  "owner_id" uuid not null,
  "business_name" text not null,
  "owner_name" text not null,
  "phone" text not null,
  "email" text not null,
  "commercial_register" text not null,
  "tax_number" text not null,
  "category_id" uuid,
  "store_address" text not null,
  "latitude" numeric(10,7),
  "longitude" numeric(10,7),
  "national_id_front_url" text not null,
  "national_id_back_url" text not null,
  "logo_url" text,
  "banner_url" text,
  "documents" jsonb default '[]'::jsonb not null,
  "status" approval_status default 'pending'::approval_status not null,
  "rejection_reason" text,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "rating" numeric(3,2) default 0 not null,
  "is_open" boolean default false not null,
  "created_at" timestamp with time zone default now() not null,
  "updated_at" timestamp with time zone default now() not null
);

create table if not exists public."wallet_transactions" (
  "id" uuid default gen_random_uuid() not null,
  "wallet_id" uuid not null,
  "amount" numeric(12,2) not null,
  "reason" text not null,
  "order_id" uuid,
  "created_at" timestamp with time zone default now() not null
);

create table if not exists public."wallets" (
  "id" uuid default gen_random_uuid() not null,
  "user_id" uuid not null,
  "balance" numeric(12,2) default 0 not null,
  "currency" text default 'USD'::text not null,
  "updated_at" timestamp with time zone default now() not null
);
alter table public."addresses" add constraint "addresses_pkey" PRIMARY KEY (id);
alter table public."app_settings" add constraint "app_settings_pkey" PRIMARY KEY (key);
alter table public."audit_logs" add constraint "audit_logs_pkey" PRIMARY KEY (id);
alter table public."cart_items" add constraint "cart_items_pkey" PRIMARY KEY (id);
alter table public."carts" add constraint "carts_pkey" PRIMARY KEY (id);
alter table public."carts" add constraint "carts_user_id_vendor_id_key" UNIQUE (user_id, vendor_id);
alter table public."categories" add constraint "categories_pkey" PRIMARY KEY (id);
alter table public."categories" add constraint "categories_slug_key" UNIQUE (slug);
alter table public."coupons" add constraint "coupons_pkey" PRIMARY KEY (id);
alter table public."coupons" add constraint "coupons_code_key" UNIQUE (code);
alter table public."delivery_tracking" add constraint "delivery_tracking_pkey" PRIMARY KEY (id);
alter table public."delivery_zones" add constraint "delivery_zones_pkey" PRIMARY KEY (id);
alter table public."invoices" add constraint "invoices_pkey" PRIMARY KEY (id);
alter table public."invoices" add constraint "invoices_invoice_number_key" UNIQUE (invoice_number);
alter table public."invoices" add constraint "invoices_order_id_key" UNIQUE (order_id);
alter table public."merchant_applications" add constraint "merchant_applications_pkey" PRIMARY KEY (id);
alter table public."notifications" add constraint "notifications_pkey" PRIMARY KEY (id);
alter table public."order_items" add constraint "order_items_pkey" PRIMARY KEY (id);
alter table public."orders" add constraint "orders_pkey" PRIMARY KEY (id);
alter table public."orders" add constraint "orders_order_number_key" UNIQUE (order_number);
alter table public."payments" add constraint "payments_pkey" PRIMARY KEY (id);
alter table public."printer_settings" add constraint "printer_settings_pkey" PRIMARY KEY (id);
alter table public."printer_settings" add constraint "printer_settings_vendor_id_key" UNIQUE (vendor_id);
alter table public."product_variants" add constraint "product_variants_pkey" PRIMARY KEY (id);
alter table public."products" add constraint "products_pkey" PRIMARY KEY (id);
alter table public."products" add constraint "products_vendor_id_sku_key" UNIQUE (vendor_id, sku);
alter table public."profiles" add constraint "profiles_pkey" PRIMARY KEY (id);
alter table public."profiles" add constraint "profiles_email_key" UNIQUE (email);
alter table public."reports" add constraint "reports_pkey" PRIMARY KEY (id);
alter table public."vendor_working_hours" add constraint "vendor_working_hours_pkey" PRIMARY KEY (id);
alter table public."vendor_working_hours" add constraint "vendor_working_hours_vendor_id_weekday_key" UNIQUE (vendor_id, weekday);
alter table public."vendors" add constraint "vendors_pkey" PRIMARY KEY (id);
alter table public."wallet_transactions" add constraint "wallet_transactions_pkey" PRIMARY KEY (id);
alter table public."wallets" add constraint "wallets_pkey" PRIMARY KEY (id);
alter table public."wallets" add constraint "wallets_user_id_key" UNIQUE (user_id);
alter table public."addresses" add constraint "addresses_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public."app_settings" add constraint "app_settings_updated_by_fkey" FOREIGN KEY (updated_by) REFERENCES profiles(id);
alter table public."audit_logs" add constraint "audit_logs_actor_id_fkey" FOREIGN KEY (actor_id) REFERENCES profiles(id);
alter table public."cart_items" add constraint "cart_items_quantity_check" CHECK (quantity > 0);
alter table public."cart_items" add constraint "cart_items_cart_id_fkey" FOREIGN KEY (cart_id) REFERENCES carts(id) ON DELETE CASCADE;
alter table public."cart_items" add constraint "cart_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
alter table public."cart_items" add constraint "cart_items_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id);
alter table public."carts" add constraint "carts_coupon_id_fkey" FOREIGN KEY (coupon_id) REFERENCES coupons(id);
alter table public."carts" add constraint "carts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public."carts" add constraint "carts_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
alter table public."categories" add constraint "categories_parent_id_fkey" FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE SET NULL;
alter table public."coupons" add constraint "coupons_discount_type_check" CHECK (discount_type = ANY (ARRAY['percentage'::text, 'fixed'::text]));
alter table public."coupons" add constraint "coupons_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
alter table public."delivery_tracking" add constraint "delivery_tracking_driver_id_fkey" FOREIGN KEY (driver_id) REFERENCES profiles(id);
alter table public."delivery_tracking" add constraint "delivery_tracking_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public."delivery_zones" add constraint "delivery_zones_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
alter table public."invoices" add constraint "invoices_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public."merchant_applications" add constraint "merchant_applications_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public."merchant_applications" add constraint "merchant_applications_reviewed_by_fkey" FOREIGN KEY (reviewed_by) REFERENCES profiles(id);
alter table public."merchant_applications" add constraint "merchant_applications_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id);
alter table public."notifications" add constraint "notifications_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public."order_items" add constraint "order_items_quantity_check" CHECK (quantity > 0);
alter table public."order_items" add constraint "order_items_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public."order_items" add constraint "order_items_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id);
alter table public."order_items" add constraint "order_items_variant_id_fkey" FOREIGN KEY (variant_id) REFERENCES product_variants(id);
alter table public."orders" add constraint "orders_address_id_fkey" FOREIGN KEY (address_id) REFERENCES addresses(id);
alter table public."orders" add constraint "orders_customer_id_fkey" FOREIGN KEY (customer_id) REFERENCES profiles(id);
alter table public."orders" add constraint "orders_driver_id_fkey" FOREIGN KEY (driver_id) REFERENCES profiles(id);
alter table public."orders" add constraint "orders_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id);
alter table public."payments" add constraint "payments_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE;
alter table public."printer_settings" add constraint "printer_settings_connection_type_check" CHECK (connection_type = ANY (ARRAY['bluetooth'::text, 'wifi'::text, 'usb'::text]));
alter table public."printer_settings" add constraint "printer_settings_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
alter table public."product_variants" add constraint "product_variants_product_id_fkey" FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE;
alter table public."products" add constraint "products_discount_price_check" CHECK (discount_price >= 0::numeric);
alter table public."products" add constraint "products_price_check" CHECK (price >= 0::numeric);
alter table public."products" add constraint "products_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id);
alter table public."products" add constraint "products_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
alter table public."profiles" add constraint "profiles_preferred_language_check" CHECK (preferred_language = ANY (ARRAY['en'::text, 'ar'::text]));
alter table public."profiles" add constraint "profiles_theme_mode_check" CHECK (theme_mode = ANY (ARRAY['light'::text, 'dark'::text, 'system'::text]));
alter table public."profiles" add constraint "profiles_id_fkey" FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
alter table public."reports" add constraint "reports_created_by_fkey" FOREIGN KEY (created_by) REFERENCES profiles(id);
alter table public."vendor_working_hours" add constraint "vendor_working_hours_weekday_check" CHECK (weekday >= 0 AND weekday <= 6);
alter table public."vendor_working_hours" add constraint "vendor_working_hours_vendor_id_fkey" FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE CASCADE;
alter table public."vendors" add constraint "vendors_approved_by_fkey" FOREIGN KEY (approved_by) REFERENCES profiles(id);
alter table public."vendors" add constraint "vendors_category_id_fkey" FOREIGN KEY (category_id) REFERENCES categories(id);
alter table public."vendors" add constraint "vendors_owner_id_fkey" FOREIGN KEY (owner_id) REFERENCES profiles(id) ON DELETE CASCADE;
alter table public."wallet_transactions" add constraint "wallet_transactions_order_id_fkey" FOREIGN KEY (order_id) REFERENCES orders(id);
alter table public."wallet_transactions" add constraint "wallet_transactions_wallet_id_fkey" FOREIGN KEY (wallet_id) REFERENCES wallets(id) ON DELETE CASCADE;
alter table public."wallets" add constraint "wallets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS idx_merchant_applications_owner_created ON public.merchant_applications USING btree (owner_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_merchant_applications_status_created ON public.merchant_applications USING btree (status, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_one_open_merchant_application_per_owner ON public.merchant_applications USING btree (owner_id) WHERE (status = ANY (ARRAY['pending'::merchant_application_status, 'under_review'::merchant_application_status, 'needs_changes'::merchant_application_status]));
CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications USING btree (user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders USING btree (customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_driver ON public.orders USING btree (driver_id);
CREATE INDEX IF NOT EXISTS idx_orders_vendor ON public.orders USING btree (vendor_id);
CREATE INDEX IF NOT EXISTS idx_products_vendor ON public.products USING btree (vendor_id);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON public.profiles USING btree (role);
CREATE INDEX IF NOT EXISTS idx_vendors_status ON public.vendors USING btree (status);

CREATE OR REPLACE FUNCTION public.current_app_role()
 RETURNS user_role
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce(
    (select p.role from public.profiles as p where p.id = auth.uid()),
    'guest'::public.user_role
  );
$function$;


CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;


CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select public.current_app_role() in ('super_admin','admin');
$function$;


CREATE OR REPLACE FUNCTION public.notify_merchant_application_submitted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.status = 'pending' and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    insert into public.notifications(user_id, title, body, data)
      select id, '{"en":"New merchant application","ar":"طلب انضمام تاجر جديد"}',
        jsonb_build_object('en', new.store_name, 'ar', new.store_name),
        jsonb_build_object('application_id', new.id)
      from public.profiles where role in ('super_admin','admin');
    insert into public.notifications(user_id, title, body, data)
      values (new.owner_id, '{"en":"Application received","ar":"تم استلام طلبك"}',
        '{"en":"Your merchant application is under review.","ar":"طلبك قيد المراجعة."}',
        jsonb_build_object('application_id', new.id));
  end if;
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.notify_order_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
$function$;


CREATE OR REPLACE FUNCTION public.owns_vendor(target_vendor uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1 from public.vendors as v
    where v.id = target_vendor and v.owner_id = auth.uid() and v.status = 'approved'
  );
$function$;


CREATE OR REPLACE FUNCTION public.protect_application_review()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if auth.uid() is null or public.is_admin() then return new; end if;
  if tg_op = 'UPDATE' and new.owner_id is distinct from old.owner_id then
    raise exception 'Application owner cannot be changed';
  end if;
  if new.status in ('approved','rejected','under_review') or new.reviewed_by is not null
      or new.reviewed_at is not null or new.vendor_id is not null then
    raise exception 'Only an administrator may review merchant applications';
  end if;
  if new.owner_id <> auth.uid() then raise exception 'Application owner must be the current user'; end if;
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.protect_profile_role()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if new.role is distinct from old.role
     and not (auth.uid() is null or public.is_admin()) then
    raise exception 'Only an administrator may change account roles';
  end if;
  if new.id is distinct from old.id then
    raise exception 'Profile identity cannot be changed';
  end if;
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.protect_vendor_approval()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if (new.status is distinct from old.status or new.approved_by is distinct from old.approved_by
      or new.approved_at is distinct from old.approved_at or new.owner_id is distinct from old.owner_id)
     and not (auth.uid() is null or public.is_admin()) then
    raise exception 'Only an administrator may change vendor approval or ownership';
  end if;
  return new;
end;
$function$;


CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;


CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end;
$function$;

alter table public."addresses" enable row level security;
create policy "addresses_owner" on public."addresses" as permissive for ALL to public using (((user_id = auth.uid()) OR is_admin())) with check (((user_id = auth.uid()) OR is_admin()));
alter table public."app_settings" enable row level security;
create policy "settings_admin_read" on public."app_settings" as permissive for SELECT to public using (is_admin());
create policy "settings_super_admin_write" on public."app_settings" as permissive for ALL to public using ((current_app_role() = 'super_admin'::user_role)) with check ((current_app_role() = 'super_admin'::user_role));
alter table public."audit_logs" enable row level security;
create policy "audit_admin_read" on public."audit_logs" as permissive for SELECT to public using (is_admin());
create policy "audit_insert_authenticated" on public."audit_logs" as permissive for INSERT to public with check ((actor_id = auth.uid()));
alter table public."cart_items" enable row level security;
create policy "cart_items_owner" on public."cart_items" as permissive for ALL to public using ((EXISTS ( SELECT 1
   FROM carts c
  WHERE ((c.id = cart_items.cart_id) AND (c.user_id = auth.uid()))))) with check ((EXISTS ( SELECT 1
   FROM carts c
  WHERE ((c.id = cart_items.cart_id) AND (c.user_id = auth.uid())))));
alter table public."carts" enable row level security;
create policy "carts_owner" on public."carts" as permissive for ALL to public using ((user_id = auth.uid())) with check ((user_id = auth.uid()));
alter table public."categories" enable row level security;
create policy "categories_admin_write" on public."categories" as permissive for ALL to public using (is_admin()) with check (is_admin());
create policy "categories_read_all" on public."categories" as permissive for SELECT to public using (true);
alter table public."coupons" enable row level security;
create policy "coupons_admin_vendor_write" on public."coupons" as permissive for ALL to public using ((is_admin() OR ((vendor_id IS NOT NULL) AND owns_vendor(vendor_id)))) with check ((is_admin() OR ((vendor_id IS NOT NULL) AND owns_vendor(vendor_id))));
create policy "coupons_read_active" on public."coupons" as permissive for SELECT to public using ((is_active OR is_admin() OR ((vendor_id IS NOT NULL) AND owns_vendor(vendor_id))));
alter table public."delivery_tracking" enable row level security;
create policy "tracking_related" on public."delivery_tracking" as permissive for ALL to public using (((driver_id = auth.uid()) OR is_admin() OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = delivery_tracking.order_id) AND (o.customer_id = auth.uid())))))) with check (((driver_id = auth.uid()) OR is_admin()));
alter table public."delivery_zones" enable row level security;
create policy "zones_related" on public."delivery_zones" as permissive for ALL to public using ((is_admin() OR owns_vendor(vendor_id))) with check ((is_admin() OR owns_vendor(vendor_id)));
alter table public."invoices" enable row level security;
create policy "invoices_related" on public."invoices" as permissive for SELECT to public using ((is_admin() OR (EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = invoices.order_id) AND ((o.customer_id = auth.uid()) OR owns_vendor(o.vendor_id)))))));
alter table public."merchant_applications" enable row level security;
create policy "merchant_applications_insert_owner" on public."merchant_applications" as permissive for INSERT to public with check (((owner_id = auth.uid()) AND (status = ANY (ARRAY['draft'::merchant_application_status, 'pending'::merchant_application_status])) AND (reviewed_by IS NULL) AND (vendor_id IS NULL)));
create policy "merchant_applications_read_owner_admin" on public."merchant_applications" as permissive for SELECT to public using (((owner_id = auth.uid()) OR is_admin()));
create policy "merchant_applications_update_owner_admin" on public."merchant_applications" as permissive for UPDATE to public using (((owner_id = auth.uid()) OR is_admin())) with check (((owner_id = auth.uid()) OR is_admin()));
alter table public."notifications" enable row level security;
create policy "notifications_owner" on public."notifications" as permissive for ALL to public using (((user_id = auth.uid()) OR is_admin())) with check (((user_id = auth.uid()) OR is_admin()));
alter table public."order_items" enable row level security;
create policy "order_items_customer_insert" on public."order_items" as permissive for INSERT to public with check ((EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND (o.customer_id = auth.uid())))));
create policy "order_items_related_read" on public."order_items" as permissive for SELECT to public using ((EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = order_items.order_id) AND ((o.customer_id = auth.uid()) OR (o.driver_id = auth.uid()) OR is_admin() OR owns_vendor(o.vendor_id))))));
alter table public."orders" enable row level security;
create policy "orders_customer_insert" on public."orders" as permissive for INSERT to public with check ((customer_id = auth.uid()));
create policy "orders_related_read" on public."orders" as permissive for SELECT to public using (((customer_id = auth.uid()) OR (driver_id = auth.uid()) OR is_admin() OR owns_vendor(vendor_id)));
create policy "orders_related_update" on public."orders" as permissive for UPDATE to public using (((driver_id = auth.uid()) OR is_admin() OR owns_vendor(vendor_id))) with check (((driver_id = auth.uid()) OR is_admin() OR owns_vendor(vendor_id)));
alter table public."payments" enable row level security;
create policy "payments_related_read" on public."payments" as permissive for SELECT to public using ((EXISTS ( SELECT 1
   FROM orders o
  WHERE ((o.id = payments.order_id) AND ((o.customer_id = auth.uid()) OR is_admin() OR owns_vendor(o.vendor_id))))));
alter table public."printer_settings" enable row level security;
create policy "printer_vendor" on public."printer_settings" as permissive for ALL to public using ((is_admin() OR owns_vendor(vendor_id))) with check ((is_admin() OR owns_vendor(vendor_id)));
alter table public."product_variants" enable row level security;
create policy "variants_product_owner" on public."product_variants" as permissive for ALL to public using ((is_admin() OR (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_variants.product_id) AND owns_vendor(p.vendor_id)))))) with check ((is_admin() OR (EXISTS ( SELECT 1
   FROM products p
  WHERE ((p.id = product_variants.product_id) AND owns_vendor(p.vendor_id))))));
alter table public."products" enable row level security;
create policy "products_read_available" on public."products" as permissive for SELECT to public using ((is_available OR is_admin() OR owns_vendor(vendor_id)));
create policy "products_vendor_write" on public."products" as permissive for ALL to public using ((is_admin() OR owns_vendor(vendor_id))) with check ((is_admin() OR owns_vendor(vendor_id)));
alter table public."profiles" enable row level security;
create policy "profiles_select_own_or_admin" on public."profiles" as permissive for SELECT to public using (((id = auth.uid()) OR is_admin()));
create policy "profiles_update_own_or_admin" on public."profiles" as permissive for UPDATE to public using (((id = auth.uid()) OR is_admin())) with check (((id = auth.uid()) OR is_admin()));
alter table public."reports" enable row level security;
create policy "reports_admin" on public."reports" as permissive for ALL to public using (is_admin()) with check (is_admin());
alter table public."vendor_working_hours" enable row level security;
create policy "vendor_hours_related" on public."vendor_working_hours" as permissive for ALL to public using ((is_admin() OR owns_vendor(vendor_id))) with check ((is_admin() OR owns_vendor(vendor_id)));
alter table public."vendors" enable row level security;
create policy "vendors_insert_owner" on public."vendors" as permissive for INSERT to public with check ((owner_id = auth.uid()));
create policy "vendors_read_approved_or_related" on public."vendors" as permissive for SELECT to public using (((status = 'approved'::approval_status) OR (owner_id = auth.uid()) OR is_admin()));
create policy "vendors_update_owner_or_admin" on public."vendors" as permissive for UPDATE to public using (((owner_id = auth.uid()) OR is_admin())) with check (((owner_id = auth.uid()) OR is_admin()));
alter table public."wallet_transactions" enable row level security;
create policy "wallet_tx_owner" on public."wallet_transactions" as permissive for SELECT to public using ((EXISTS ( SELECT 1
   FROM wallets w
  WHERE ((w.id = wallet_transactions.wallet_id) AND ((w.user_id = auth.uid()) OR is_admin())))));
alter table public."wallets" enable row level security;
create policy "wallet_owner" on public."wallets" as permissive for SELECT to public using (((user_id = auth.uid()) OR is_admin()));
CREATE TRIGGER set_carts_updated_at BEFORE UPDATE ON carts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_merchant_applications_updated_at BEFORE UPDATE ON merchant_applications FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_notify_merchant_application_submitted AFTER INSERT OR UPDATE OF status ON merchant_applications FOR EACH ROW EXECUTE FUNCTION notify_merchant_application_submitted();
CREATE TRIGGER trg_protect_application_review BEFORE INSERT OR UPDATE ON merchant_applications FOR EACH ROW EXECUTE FUNCTION protect_application_review();
CREATE TRIGGER set_orders_updated_at BEFORE UPDATE ON orders FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_order_status_notify AFTER INSERT OR UPDATE OF status ON orders FOR EACH ROW EXECUTE FUNCTION notify_order_change();
CREATE TRIGGER set_products_updated_at BEFORE UPDATE ON products FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER set_profiles_updated_at BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_protect_profile_role BEFORE UPDATE ON profiles FOR EACH ROW EXECUTE FUNCTION protect_profile_role();
CREATE TRIGGER set_vendors_updated_at BEFORE UPDATE ON vendors FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_protect_vendor_approval BEFORE UPDATE ON vendors FOR EACH ROW EXECUTE FUNCTION protect_vendor_approval();

grant usage on schema public to anon, authenticated, service_role;
grant SELECT, INSERT, UPDATE, DELETE on table public."addresses" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."addresses" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."addresses" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."app_settings" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."app_settings" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."app_settings" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."audit_logs" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."audit_logs" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."audit_logs" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."cart_items" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."cart_items" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."cart_items" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."carts" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."carts" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."carts" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."categories" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."categories" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."categories" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."coupons" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."coupons" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."coupons" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."delivery_tracking" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."delivery_tracking" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."delivery_tracking" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."delivery_zones" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."delivery_zones" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."delivery_zones" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."invoices" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."invoices" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."invoices" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."merchant_applications" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."merchant_applications" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."merchant_applications" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."notifications" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."notifications" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."notifications" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."order_items" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."order_items" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."order_items" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."orders" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."orders" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."orders" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."payments" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."payments" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."payments" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."printer_settings" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."printer_settings" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."printer_settings" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."product_variants" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."product_variants" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."product_variants" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."products" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."products" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."products" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."profiles" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."profiles" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."profiles" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."reports" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."reports" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."reports" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."vendor_working_hours" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."vendor_working_hours" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."vendor_working_hours" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."vendors" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."vendors" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."vendors" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."wallet_transactions" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."wallet_transactions" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."wallet_transactions" to "service_role";
grant SELECT, INSERT, UPDATE, DELETE on table public."wallets" to "anon";
grant SELECT, INSERT, UPDATE, DELETE on table public."wallets" to "authenticated";
grant SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER on table public."wallets" to "service_role";
revoke all on function public."current_app_role"() from public;
grant execute on function public."current_app_role"() to "anon";
grant execute on function public."current_app_role"() to "authenticated";
grant execute on function public."current_app_role"() to "service_role";
revoke all on function public."handle_new_user"() from public;
grant execute on function public."handle_new_user"() to "anon";
grant execute on function public."handle_new_user"() to "authenticated";
grant execute on function public."handle_new_user"() to "service_role";
revoke all on function public."is_admin"() from public;
grant execute on function public."is_admin"() to "anon";
grant execute on function public."is_admin"() to "authenticated";
grant execute on function public."is_admin"() to "service_role";
revoke all on function public."notify_merchant_application_submitted"() from public;
grant execute on function public."notify_merchant_application_submitted"() to "anon";
grant execute on function public."notify_merchant_application_submitted"() to "authenticated";
grant execute on function public."notify_merchant_application_submitted"() to "service_role";
revoke all on function public."notify_order_change"() from public;
grant execute on function public."notify_order_change"() to "anon";
grant execute on function public."notify_order_change"() to "authenticated";
grant execute on function public."notify_order_change"() to "service_role";
revoke all on function public."owns_vendor"(target_vendor uuid) from public;
grant execute on function public."owns_vendor"(target_vendor uuid) to "anon";
grant execute on function public."owns_vendor"(target_vendor uuid) to "authenticated";
grant execute on function public."owns_vendor"(target_vendor uuid) to "service_role";
revoke all on function public."protect_application_review"() from public;
grant execute on function public."protect_application_review"() to "anon";
grant execute on function public."protect_application_review"() to "authenticated";
grant execute on function public."protect_application_review"() to "service_role";
revoke all on function public."protect_profile_role"() from public;
grant execute on function public."protect_profile_role"() to "anon";
grant execute on function public."protect_profile_role"() to "authenticated";
grant execute on function public."protect_profile_role"() to "service_role";
revoke all on function public."protect_vendor_approval"() from public;
grant execute on function public."protect_vendor_approval"() to "anon";
grant execute on function public."protect_vendor_approval"() to "authenticated";
grant execute on function public."protect_vendor_approval"() to "service_role";
revoke all on function public."rls_auto_enable"() from public;
grant execute on function public."rls_auto_enable"() to "anon";
grant execute on function public."rls_auto_enable"() to "authenticated";
grant execute on function public."rls_auto_enable"() to "service_role";
revoke all on function public."set_updated_at"() from public;
grant execute on function public."set_updated_at"() to "anon";
grant execute on function public."set_updated_at"() to "authenticated";
grant execute on function public."set_updated_at"() to "service_role";

-- Supabase Storage buckets and object policies present in the remote baseline.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values
  ('avatars','avatars',true,5242880,array['image/png','image/jpeg','image/webp']),
  ('invoices','invoices',false,10485760,array['application/pdf']),
  ('product-media','product-media',true,10485760,array['image/png','image/jpeg','image/webp']),
  ('store-media','store-media',true,10485760,array['image/png','image/jpeg','image/webp']),
  ('vendor-documents','vendor-documents',false,20971520,array['image/png','image/jpeg','image/webp','application/pdf'])
on conflict (id) do nothing;
create policy storage_authenticated_upload on storage.objects for insert to public
with check (auth.uid() is not null and bucket_id=any(array['avatars','vendor-documents','store-media','product-media','invoices']) and (bucket_id<>'vendor-documents' or (storage.foldername(name))[1]=auth.uid()::text));
create policy storage_owner_delete on storage.objects for delete to public
using (public.is_admin() or owner=auth.uid());
create policy storage_owner_update_delete on storage.objects for update to public
using (public.is_admin() or owner=auth.uid()) with check (public.is_admin() or owner=auth.uid());
create policy storage_private_owner_read on storage.objects for select to public
using (public.is_admin() or owner=auth.uid() or bucket_id=any(array['avatars','store-media','product-media']));
create policy storage_public_media_read on storage.objects for select to public
using (bucket_id=any(array['avatars','store-media','product-media']));

-- Reconnect Supabase Auth user lifecycle to the profile bootstrap function.
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert or update of email on auth.users
for each row execute function public.handle_new_user();

-- Keep row-level security enabled for future public tables created by migrations.
do $$ begin
  if not exists(select 1 from pg_event_trigger where evtname='ensure_rls') then
    execute 'create event trigger ensure_rls on ddl_command_end when tag in (''CREATE TABLE'', ''CREATE TABLE AS'', ''SELECT INTO'') execute function public.rls_auto_enable()';
  end if;
end $$;