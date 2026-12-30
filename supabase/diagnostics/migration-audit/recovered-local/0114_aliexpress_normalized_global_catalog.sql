begin;

create table if not exists public.global_product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  external_variant_id text not null,
  name jsonb not null default '{}'::jsonb,
  sku text,
  stock_quantity integer not null default 0 check (stock_quantity >= 0),
  is_available boolean not null default false,
  supplier_currency text not null check (supplier_currency ~ '^[A-Z]{3}$'),
  supplier_price numeric(14,4) not null check (supplier_price >= 0),
  supplier_shipping numeric(14,4) not null default 0 check (supplier_shipping >= 0),
  original_payload jsonb not null default '{}'::jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(product_id,external_variant_id)
);
create index if not exists global_product_variants_product_available_idx
  on public.global_product_variants(product_id,is_available,deleted_at);

create table if not exists public.global_product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  external_image_id text,
  source_url text not null,
  stored_url text,
  sort_order integer not null default 0 check (sort_order >= 0),
  is_primary boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique(product_id,source_url)
);
create index if not exists global_product_images_product_order_idx
  on public.global_product_images(product_id,sort_order,deleted_at);

create table if not exists public.global_product_prices (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products(id) on delete cascade,
  variant_id uuid references public.global_product_variants(id) on delete cascade,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  supplier_cost numeric(14,4) not null check (supplier_cost >= 0),
  shipping_cost numeric(14,4) not null default 0 check (shipping_cost >= 0),
  fx_rate numeric(18,8) not null check (fx_rate > 0),
  landed_cost_egp numeric(14,2) not null check (landed_cost_egp >= 0),
  sale_price_egp numeric(14,2) not null check (sale_price_egp > 0),
  margin_percent numeric(8,4) not null default 0 check (margin_percent >= 0),
  pricing_snapshot jsonb not null default '{}'::jsonb,
  captured_at timestamptz not null default now()
);
create index if not exists global_product_prices_product_captured_idx
  on public.global_product_prices(product_id,captured_at desc);

create table if not exists public.global_product_sync_logs (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  external_product_id text,
  sync_type text not null check (sync_type in ('provider_sync','stock_sync','price_sync','product_detail','manual_import')),
  status text not null check (status in ('running','completed','failed','blocked')),
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  error_code text,
  response_metadata jsonb not null default '{}'::jsonb,
  idempotency_key text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(provider_id,idempotency_key)
);
alter table public.global_product_sync_logs
  add column if not exists created_at timestamptz not null default now();
create index if not exists global_product_sync_logs_provider_created_idx
  on public.global_product_sync_logs(provider_id,created_at desc);

create table if not exists public.global_fulfillment_items (
  id uuid primary key default gen_random_uuid(),
  fulfillment_id uuid not null references public.global_fulfillments(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  variant_id uuid references public.global_product_variants(id) on delete set null,
  external_product_id text,
  external_variant_id text,
  quantity integer not null check (quantity > 0),
  supplier_cost_snapshot numeric(14,4) not null check (supplier_cost_snapshot >= 0),
  sale_price_snapshot numeric(14,2) not null check (sale_price_snapshot >= 0),
  currency_snapshot text not null check (currency_snapshot ~ '^[A-Z]{3}$'),
  fx_rate_snapshot numeric(18,8) not null check (fx_rate_snapshot > 0),
  created_at timestamptz not null default now()
);
create index if not exists global_fulfillment_items_fulfillment_idx
  on public.global_fulfillment_items(fulfillment_id);

create table if not exists public.global_shipping_tracking (
  id uuid primary key default gen_random_uuid(),
  fulfillment_id uuid not null references public.global_fulfillments(id) on delete cascade,
  carrier_name text,
  tracking_number text,
  tracking_url text,
  status text,
  shipped_at timestamptz,
  estimated_delivery_from date,
  estimated_delivery_to date,
  last_update_at timestamptz,
  provider_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(fulfillment_id,tracking_number)
);
create index if not exists global_shipping_tracking_fulfillment_idx
  on public.global_shipping_tracking(fulfillment_id,last_update_at desc);

alter table public.global_product_variants enable row level security;
alter table public.global_product_images enable row level security;
alter table public.global_product_prices enable row level security;
alter table public.global_product_sync_logs enable row level security;
alter table public.global_fulfillment_items enable row level security;
alter table public.global_shipping_tracking enable row level security;

revoke all on public.global_product_variants,public.global_product_images,public.global_product_prices,
  public.global_product_sync_logs,public.global_fulfillment_items,public.global_shipping_tracking
  from anon,authenticated;

drop policy if exists global_variants_admin on public.global_product_variants;
create policy global_variants_admin on public.global_product_variants for all to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')))
  with check (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));

drop policy if exists global_images_admin on public.global_product_images;
create policy global_images_admin on public.global_product_images for all to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')))
  with check (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));

drop policy if exists global_prices_admin on public.global_product_prices;
create policy global_prices_admin on public.global_product_prices for all to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')))
  with check (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));

drop policy if exists global_sync_logs_admin on public.global_product_sync_logs;
create policy global_sync_logs_admin on public.global_product_sync_logs for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));

drop policy if exists global_fulfillment_items_admin on public.global_fulfillment_items;
create policy global_fulfillment_items_admin on public.global_fulfillment_items for all to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')))
  with check (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')));

drop policy if exists global_shipping_tracking_admin on public.global_shipping_tracking;
create policy global_shipping_tracking_admin on public.global_shipping_tracking for all to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')))
  with check (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')));

commit;
