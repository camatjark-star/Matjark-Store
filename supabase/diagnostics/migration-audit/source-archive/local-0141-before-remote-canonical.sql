begin;
-- The remote 0140 schema already created these tables. Add only the missing columns.
alter table public.local_dropship_providers
  add column if not exists customer_cod_supported boolean not null default false,
  add column if not exists customer_cod_terms text not null default '',
  add column if not exists customer_cod_verified_by uuid references public.profiles(id) on delete set null,
  add column if not exists customer_cod_verified_at timestamptz;
alter table public.local_dropship_store_product_variants
  add column if not exists supplier_cost_snapshot numeric(14,2),
  add column if not exists sale_price_snapshot numeric(14,2);
alter table public.local_dropship_orders
  add column if not exists tracking_number text,
  add column if not exists tracking_url text;
create table if not exists public.local_dropship_providers (
  id text primary key check (id in ('safka','taager','angazny','msweq')),
  display_name text not null,
  integration_status text not null default 'needs_configuration'
    check (integration_status in ('not_connected','needs_configuration','testing','connected','paused','error','access_required')),
  public_status_message text not null default '',
  capabilities jsonb not null default '[]'::jsonb,
  customer_cod_supported boolean not null default false,
  customer_cod_terms text not null default '',
  customer_cod_verified_by uuid references public.profiles(id) on delete set null,
  customer_cod_verified_at timestamptz,
  last_verified_at timestamptz,
  last_sync_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.local_dropship_providers(id,display_name,integration_status,public_status_message,capabilities) values
  ('safka','صفقة Safqa','needs_configuration','واجهة Safka Public API موثقة؛ يلزم مفتاح API معتمد للحساب.','["read_products","read_shipping_prices","create_orders","product_webhook","order_status_webhook"]'::jsonb),
  ('taager','تاجر Taager','access_required','بانتظار وثائق API رسمية وبيانات وصول من المورد.','[]'::jsonb),
  ('angazny','أنجزني Angazny','access_required','بانتظار وثائق API رسمية وبيانات وصول من المورد.','[]'::jsonb),
  ('msweq','مسوق Msweq','access_required','بانتظار وثائق API رسمية وبيانات وصول من المورد.','[]'::jsonb)
on conflict(id) do nothing;

create table if not exists public.local_dropship_credentials (
  provider_id text primary key references public.local_dropship_providers(id) on delete cascade,
  api_key_ciphertext text,
  webhook_token_ciphertext text,
  key_version text not null default 'v1',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.local_dropship_credentials enable row level security;
revoke all on public.local_dropship_credentials from public,anon,authenticated;
grant all on public.local_dropship_credentials to service_role;

create table if not exists public.local_dropship_webhook_tokens (
  provider_id text primary key references public.local_dropship_providers(id) on delete cascade,
  token_hash text not null,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.local_dropship_webhook_tokens enable row level security;
revoke all on public.local_dropship_webhook_tokens from public,anon,authenticated;
grant all on public.local_dropship_webhook_tokens to service_role;

create table if not exists public.local_dropship_products (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.local_dropship_providers(id) on delete restrict,
  external_product_id text not null,
  external_sku text,
  name jsonb not null default '{}'::jsonb,
  description jsonb not null default '{}'::jsonb,
  images jsonb not null default '[]'::jsonb check (jsonb_typeof(images)='array'),
  category_name text,
  currency text not null default 'EGP' check (currency ~ '^[A-Z]{3}$'),
  source_price numeric(14,2) check (source_price is null or source_price>=0),
  supplier_cost_egp numeric(14,2) check (supplier_cost_egp is null or supplier_cost_egp>=0),
  manual_stock_quantity integer check (manual_stock_quantity is null or manual_stock_quantity>=0),
  provider_available boolean not null default false,
  variants jsonb not null default '[]'::jsonb check (jsonb_typeof(variants)='array'),
  weight_grams integer check (weight_grams is null or weight_grams>=0),
  shipping_note text not null default '',
  source_payload jsonb not null default '{}'::jsonb,
  source_status text not null default 'review' check (source_status in ('review','published','paused','unavailable','archived')),
  last_synced_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider_id,external_product_id)
);
create index if not exists local_dropship_products_status_idx on public.local_dropship_products(provider_id,source_status,updated_at desc);
create index if not exists local_dropship_products_available_idx on public.local_dropship_products(provider_id,provider_available) where source_status='published';

create or replace function public.guard_local_dropship_product_availability()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not new.provider_available and new.source_status='published' then new.source_status:='unavailable'; end if;
  if tg_op='UPDATE' then
    update public.local_dropship_store_product_variants mapping set provider_available=coalesce((
      select (variant->>'is_available')::boolean from jsonb_array_elements(new.variants) variant where variant->>'_id'=mapping.external_variant_id limit 1
    ),false)
    from public.local_dropship_store_products listing
    where listing.id=mapping.store_product_id and listing.source_product_id=new.id;
    update public.product_variants variant set is_available=mapping.provider_available
    from public.local_dropship_store_product_variants mapping join public.local_dropship_store_products listing on listing.id=mapping.store_product_id
    where variant.id=mapping.product_variant_id and listing.source_product_id=new.id;
  end if;
  if tg_op='UPDATE' and new.provider_available is false then
    update public.local_dropship_store_products set source_status='unavailable',updated_at=now() where source_product_id=new.id and source_status='active';
    update public.products p set is_available=false,updated_at=now()
      from public.local_dropship_store_products sp where sp.product_id=p.id and sp.source_product_id=new.id;
  elsif tg_op='UPDATE' and new.source_status in ('paused','archived','unavailable') then
    update public.local_dropship_store_products set source_status=case when new.source_status='unavailable' then 'unavailable' else 'paused' end,updated_at=now()
      where source_product_id=new.id and source_status='active';
    update public.products p set is_available=false,updated_at=now()
      from public.local_dropship_store_products sp where sp.product_id=p.id and sp.source_product_id=new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_local_dropship_product_availability() from public,anon,authenticated;
drop trigger if exists local_dropship_product_availability_guard on public.local_dropship_products;
create trigger local_dropship_product_availability_guard before insert or update of provider_available,source_status on public.local_dropship_products
  for each row execute function public.guard_local_dropship_product_availability();

create table if not exists public.local_dropship_store_products (
  id uuid primary key default gen_random_uuid(),
  source_product_id uuid not null references public.local_dropship_products(id) on delete restrict,
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  product_id uuid not null unique references public.products(id) on delete cascade,
  markup_egp numeric(14,2) not null check (markup_egp>=0),
  supplier_cost_snapshot numeric(14,2) not null check (supplier_cost_snapshot>=0),
  sale_price_snapshot numeric(14,2) not null check (sale_price_snapshot>0),
  source_status text not null default 'active' check (source_status in ('active','paused','unavailable')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(vendor_id,source_product_id)
);
create index if not exists local_dropship_store_products_vendor_idx on public.local_dropship_store_products(vendor_id,created_at desc);

create table if not exists public.local_dropship_store_product_variants (
  id uuid primary key default gen_random_uuid(),
  store_product_id uuid not null references public.local_dropship_store_products(id) on delete cascade,
  product_variant_id uuid not null unique references public.product_variants(id) on delete cascade,
  external_variant_id text not null,
  supplier_cost_snapshot numeric(14,2) not null check (supplier_cost_snapshot>=0),
  sale_price_snapshot numeric(14,2) not null check (sale_price_snapshot>0),
  provider_available boolean not null default true,
  created_at timestamptz not null default now(),
  unique(store_product_id,external_variant_id)
);

create or replace function public.guard_local_dropship_order_item()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_listing public.local_dropship_store_products%rowtype; v_source public.local_dropship_products%rowtype; v_provider_status text; v_variant_count integer; v_external_variant text; v_payment_method text; v_cod_supported boolean;
begin
  select * into v_listing from public.local_dropship_store_products where product_id=new.product_id and source_status='active';
  if not found then return new; end if;
  select * into v_source from public.local_dropship_products where id=v_listing.source_product_id;
  select integration_status into v_provider_status from public.local_dropship_providers where id=v_source.provider_id;
  if v_source.id is null or v_source.source_status<>'published' or not v_source.provider_available or v_provider_status<>'connected' then
    raise exception 'Local supplier product is unavailable' using errcode='23514';
  end if;
  select payment_method into v_payment_method from public.orders where id=new.order_id;
  if lower(coalesce(v_payment_method,'')) in ('cash','cod','cash_on_delivery') then
    select customer_cod_supported into v_cod_supported from public.local_dropship_providers where id=v_source.provider_id;
    if not coalesce(v_cod_supported,false) then
      raise exception 'Cash on delivery is not enabled for this local supplier' using errcode='23514';
    end if;
  end if;
  select count(*) into v_variant_count from public.local_dropship_store_product_variants where store_product_id=v_listing.id;
  if v_variant_count>0 then
    select external_variant_id into v_external_variant from public.local_dropship_store_product_variants where store_product_id=v_listing.id and product_variant_id=new.variant_id and provider_available;
    if v_external_variant is null then raise exception 'Local supplier variant is unavailable' using errcode='23514'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_local_dropship_order_item() from public,anon,authenticated;
drop trigger if exists local_dropship_order_item_guard on public.order_items;
create trigger local_dropship_order_item_guard before insert or update of product_id,variant_id,quantity on public.order_items
  for each row execute function public.guard_local_dropship_order_item();

create table if not exists public.local_dropship_product_events (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.local_dropship_products(id) on delete cascade,
  event_type text not null check (event_type in ('imported','updated','availability_changed','reviewed','published','paused','archived')),
  previous_status text,
  next_status text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists local_dropship_product_events_product_idx on public.local_dropship_product_events(product_id,created_at desc);

create table if not exists public.local_dropship_sync_runs (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.local_dropship_providers(id) on delete cascade,
  operation text not null check (operation in ('connection_test','product_sync','shipping_price_sync','order_status_sync')),
  status text not null check (status in ('running','completed','partial','failed')),
  imported_count integer not null default 0 check (imported_count>=0),
  updated_count integer not null default 0 check (updated_count>=0),
  error_count integer not null default 0 check (error_count>=0),
  response_time_ms integer check (response_time_ms is null or response_time_ms>=0),
  safe_error_code text,
  metadata jsonb not null default '{}'::jsonb,
  requested_by uuid references public.profiles(id) on delete set null,
  started_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists local_dropship_sync_runs_recent_idx on public.local_dropship_sync_runs(provider_id,started_at desc);

create table if not exists public.local_dropship_shipping_prices (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.local_dropship_providers(id) on delete cascade,
  external_id text not null,
  governorate_name text not null,
  governorate_name_ar text not null default '',
  price numeric(14,2) not null check (price>=0),
  cities jsonb not null default '[]'::jsonb check (jsonb_typeof(cities)='array'),
  is_active boolean not null default true,
  last_synced_at timestamptz not null default now(),
  unique(provider_id,external_id)
);
create index if not exists local_dropship_shipping_prices_active_idx on public.local_dropship_shipping_prices(provider_id,is_active,governorate_name_ar);

create table if not exists public.local_dropship_orders (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  provider_id text not null references public.local_dropship_providers(id) on delete restrict,
  idempotency_key text not null unique,
  external_order_id text,
  external_serial_number text,
  tracking_number text,
  tracking_url text,
  status text not null default 'awaiting_dispatch' check (status in ('awaiting_dispatch','sending','accepted','preparing','shipped','delivered','cancelled','returned','failed','manual_review')),
  shipping_governorate_id text,
  shipping_city_id text,
  provider_total numeric(14,2) check (provider_total is null or provider_total>=0),
  provider_commission numeric(14,2) check (provider_commission is null or provider_commission>=0),
  supplier_cost_total numeric(14,2) not null default 0 check (supplier_cost_total>=0),
  customer_sales_total numeric(14,2) not null default 0 check (customer_sales_total>=0),
  platform_commission numeric(14,2) check (platform_commission is null or platform_commission>=0),
  attempt_count integer not null default 0 check (attempt_count>=0),
  last_error_code text,
  response_metadata jsonb not null default '{}'::jsonb,
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(order_id,provider_id)
);
create index if not exists local_dropship_orders_status_idx on public.local_dropship_orders(status,created_at desc);
create index if not exists local_dropship_orders_vendor_idx on public.local_dropship_orders(vendor_id,created_at desc);
create unique index if not exists local_dropship_orders_external_unique_idx on public.local_dropship_orders(provider_id,external_order_id) where external_order_id is not null;

create table if not exists public.local_dropship_order_items (
  id uuid primary key default gen_random_uuid(),
  supplier_order_id uuid not null references public.local_dropship_orders(id) on delete cascade,
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  source_product_id uuid not null references public.local_dropship_products(id) on delete restrict,
  external_product_id text not null,
  external_variant_id text,
  quantity integer not null check (quantity>0),
  supplier_unit_cost numeric(14,2) not null check (supplier_unit_cost>=0),
  customer_unit_price numeric(14,2) not null check (customer_unit_price>=0),
  created_at timestamptz not null default now(),
  unique(order_item_id)
);

create table if not exists public.local_dropship_order_events (
  id uuid primary key default gen_random_uuid(),
  supplier_order_id uuid not null references public.local_dropship_orders(id) on delete cascade,
  event_type text not null,
  previous_status text,
  next_status text,
  external_event_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique(external_event_id)
);
create index if not exists local_dropship_order_events_order_idx on public.local_dropship_order_events(supplier_order_id,created_at desc);

create table if not exists public.local_dropship_settlements (
  id uuid primary key default gen_random_uuid(),
  supplier_order_id uuid not null references public.local_dropship_orders(id) on delete restrict,
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  settlement_type text not null check (settlement_type in ('supplier_payable','supplier_paid','cod_collected','refund','platform_commission')),
  amount numeric(14,2) not null check (amount>0),
  currency text not null default 'EGP' check (currency ~ '^[A-Z]{3}$'),
  reference text,
  note text not null default '',
  idempotency_key text not null unique,
  recorded_by uuid references public.profiles(id) on delete set null,
  effective_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create or replace function public.reject_local_dropship_settlement_mutation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  raise exception 'Local supplier settlement records are append-only' using errcode='55000';
end;
$$;
revoke all on function public.reject_local_dropship_settlement_mutation() from public,anon,authenticated;
drop trigger if exists local_dropship_settlement_append_only on public.local_dropship_settlements;
create trigger local_dropship_settlement_append_only before update or delete on public.local_dropship_settlements
  for each row execute function public.reject_local_dropship_settlement_mutation();

alter table public.local_dropship_providers enable row level security;
alter table public.local_dropship_products enable row level security;
alter table public.local_dropship_store_products enable row level security;
alter table public.local_dropship_store_product_variants enable row level security;
alter table public.local_dropship_product_events enable row level security;
alter table public.local_dropship_sync_runs enable row level security;
alter table public.local_dropship_shipping_prices enable row level security;
alter table public.local_dropship_orders enable row level security;
alter table public.local_dropship_order_items enable row level security;
alter table public.local_dropship_order_events enable row level security;
alter table public.local_dropship_settlements enable row level security;

drop policy if exists local_dropship_providers_read on public.local_dropship_providers;
create policy local_dropship_providers_read on public.local_dropship_providers for select to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage') or public.current_app_role()='vendor'::public.user_role);
drop policy if exists local_dropship_providers_admin_write on public.local_dropship_providers;
create policy local_dropship_providers_admin_write on public.local_dropship_providers for all to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'))
  with check (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'));

drop policy if exists local_dropship_products_admin_all on public.local_dropship_products;
create policy local_dropship_products_admin_all on public.local_dropship_products for all to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'))
  with check (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'));
drop policy if exists local_dropship_products_vendor_read on public.local_dropship_products;
create policy local_dropship_products_vendor_read on public.local_dropship_products for select to authenticated
  using (source_status='published' and provider_available and exists(select 1 from public.local_dropship_providers provider where provider.id=provider_id and provider.integration_status='connected')
    and exists(select 1 from public.vendors v where v.owner_id=auth.uid() and v.status='approved' and v.is_open));

drop policy if exists local_dropship_store_products_admin_read on public.local_dropship_store_products;
create policy local_dropship_store_products_admin_read on public.local_dropship_store_products for select to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage'));
drop policy if exists local_dropship_store_products_vendor_read on public.local_dropship_store_products;
create policy local_dropship_store_products_vendor_read on public.local_dropship_store_products for select to authenticated
  using (exists(select 1 from public.vendors v where v.id=vendor_id and v.owner_id=auth.uid()));
drop policy if exists local_dropship_store_product_variants_read on public.local_dropship_store_product_variants;
create policy local_dropship_store_product_variants_read on public.local_dropship_store_product_variants for select to authenticated
  using (exists(select 1 from public.local_dropship_store_products sp join public.vendors v on v.id=sp.vendor_id where sp.id=store_product_id and (v.owner_id=auth.uid() or public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'))));

drop policy if exists local_dropship_product_events_admin_read on public.local_dropship_product_events;
create policy local_dropship_product_events_admin_read on public.local_dropship_product_events for select to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'));
drop policy if exists local_dropship_sync_runs_admin_read on public.local_dropship_sync_runs;
create policy local_dropship_sync_runs_admin_read on public.local_dropship_sync_runs for select to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'));
drop policy if exists local_dropship_shipping_prices_admin_all on public.local_dropship_shipping_prices;
create policy local_dropship_shipping_prices_admin_all on public.local_dropship_shipping_prices for all to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'))
  with check (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'));
drop policy if exists local_dropship_orders_admin_read on public.local_dropship_orders;
create policy local_dropship_orders_admin_read on public.local_dropship_orders for select to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage'));
drop policy if exists local_dropship_orders_vendor_read on public.local_dropship_orders;
create policy local_dropship_orders_vendor_read on public.local_dropship_orders for select to authenticated
  using (exists(select 1 from public.vendors v where v.id=vendor_id and v.owner_id=auth.uid()));
drop policy if exists local_dropship_order_items_admin_read on public.local_dropship_order_items;
create policy local_dropship_order_items_admin_read on public.local_dropship_order_items for select to authenticated
  using (exists(select 1 from public.local_dropship_orders o where o.id=supplier_order_id and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage'))));
drop policy if exists local_dropship_order_items_vendor_read on public.local_dropship_order_items;
create policy local_dropship_order_items_vendor_read on public.local_dropship_order_items for select to authenticated
  using (exists(select 1 from public.local_dropship_orders o join public.vendors v on v.id=o.vendor_id where o.id=supplier_order_id and v.owner_id=auth.uid()));
drop policy if exists local_dropship_order_events_admin_read on public.local_dropship_order_events;
create policy local_dropship_order_events_admin_read on public.local_dropship_order_events for select to authenticated
  using (exists(select 1 from public.local_dropship_orders o where o.id=supplier_order_id and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage'))));
drop policy if exists local_dropship_order_events_vendor_read on public.local_dropship_order_events;
create policy local_dropship_order_events_vendor_read on public.local_dropship_order_events for select to authenticated
  using (exists(select 1 from public.local_dropship_orders o join public.vendors v on v.id=o.vendor_id where o.id=supplier_order_id and v.owner_id=auth.uid()));
drop policy if exists local_dropship_settlements_admin_read on public.local_dropship_settlements;
create policy local_dropship_settlements_admin_read on public.local_dropship_settlements for select to authenticated
  using (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('payments.manage'));
drop policy if exists local_dropship_settlements_vendor_read on public.local_dropship_settlements;
create policy local_dropship_settlements_vendor_read on public.local_dropship_settlements for select to authenticated
  using (exists(select 1 from public.vendors v where v.id=vendor_id and v.owner_id=auth.uid()));

revoke insert,update,delete on public.local_dropship_products,public.local_dropship_store_products,public.local_dropship_orders,
  public.local_dropship_order_items,public.local_dropship_order_events,public.local_dropship_settlements from anon,authenticated;
grant select on public.local_dropship_providers,public.local_dropship_products,public.local_dropship_store_products,
  public.local_dropship_store_product_variants,public.local_dropship_product_events,public.local_dropship_sync_runs,public.local_dropship_orders,
  public.local_dropship_shipping_prices,public.local_dropship_order_items,public.local_dropship_order_events,public.local_dropship_settlements to authenticated;
grant all on public.local_dropship_providers,public.local_dropship_products,public.local_dropship_store_products,
  public.local_dropship_store_product_variants,
  public.local_dropship_product_events,public.local_dropship_sync_runs,public.local_dropship_shipping_prices,public.local_dropship_orders,
  public.local_dropship_order_items,public.local_dropship_order_events,public.local_dropship_settlements to service_role;

create or replace function public.local_dropship_get_cart_payment_policy()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_has_local boolean; v_cash_allowed boolean; v_blocked_names jsonb;
begin
  if v_actor is null or not public.is_active_account() then raise exception 'Active customer access required' using errcode='42501'; end if;
  select exists(
    select 1 from public.carts c join public.cart_items ci on ci.cart_id=c.id
    join public.local_dropship_store_products listing on listing.product_id=ci.product_id and listing.source_status='active'
    where c.user_id=v_actor
  ) into v_has_local;
  select coalesce(bool_and(provider.integration_status='connected' and provider.customer_cod_supported),false),
    coalesce(jsonb_agg(distinct provider.display_name) filter(where provider.integration_status<>'connected' or not provider.customer_cod_supported),'[]'::jsonb)
    into v_cash_allowed,v_blocked_names
  from public.carts c join public.cart_items ci on ci.cart_id=c.id
  join public.local_dropship_store_products listing on listing.product_id=ci.product_id and listing.source_status='active'
  join public.local_dropship_products source on source.id=listing.source_product_id
  join public.local_dropship_providers provider on provider.id=source.provider_id
  where c.user_id=v_actor;
  if not v_has_local then v_cash_allowed:=true; end if;
  return jsonb_build_object('has_local_dropship_items',coalesce(v_has_local,false),'cash_allowed',coalesce(v_cash_allowed,false),'blocked_provider_names',coalesce(v_blocked_names,'[]'::jsonb));
end;
$$;
revoke all on function public.local_dropship_get_cart_payment_policy() from public,anon;
grant execute on function public.local_dropship_get_cart_payment_policy() to authenticated;

create or replace function public.add_local_dropship_product_to_store(p_source_product_id uuid,p_markup_egp numeric,p_sale_price numeric,p_category_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_vendor public.vendors%rowtype; v_source public.local_dropship_products%rowtype; v_product_id uuid; v_store_product_id uuid; v_variant_product_id uuid; v_sku text; v_variant jsonb; v_variant_name text; v_variant_cost numeric; v_variant_price numeric;
begin
  if v_actor is null or not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or p_markup_egp<0 or p_sale_price<=0 or p_category_id is null then raise exception 'Merchant product access required' using errcode='42501'; end if;
  select * into v_vendor from public.vendors where owner_id=v_actor and status='approved' and is_open for share;
  if not found then raise exception 'Approved open store required' using errcode='42501'; end if;
  select * into v_source from public.local_dropship_products where id=p_source_product_id for share;
  if not found or v_source.source_status<>'published' or not v_source.provider_available or v_source.supplier_cost_egp is null or p_sale_price<v_source.supplier_cost_egp or abs((p_sale_price-v_source.supplier_cost_egp)-p_markup_egp)>0.01
    or not exists(select 1 from public.local_dropship_providers provider where provider.id=v_source.provider_id and provider.integration_status='connected') then raise exception 'Supplier product is unavailable or not approved' using errcode='23514'; end if;
  if exists(select 1 from public.local_dropship_store_products where vendor_id=v_vendor.id and source_product_id=v_source.id) then raise exception 'Supplier product already added to store' using errcode='23505'; end if;
  if coalesce(v_vendor.inventory_mode,'tracked')='tracked' and v_source.manual_stock_quantity is null then raise exception 'Tracked stores need a verified stock quantity' using errcode='23514'; end if;
  if not exists(select 1 from public.vendor_categories vc join public.categories c on c.id=vc.category_id where vc.vendor_id=v_vendor.id and vc.category_id=p_category_id and c.is_active) then raise exception 'Product category must be assigned to the merchant store' using errcode='23514'; end if;
  v_sku:='LD-'||upper(substr(replace(v_source.id::text,'-',''),1,16));
  insert into public.products(vendor_id,category_id,name,description,images,sku,barcode,price,stock_quantity,is_available)
    values(v_vendor.id,p_category_id,v_source.name,v_source.description,v_source.images,v_sku,v_source.external_sku,p_sale_price,coalesce(v_source.manual_stock_quantity,0),true) returning id into v_product_id;
  insert into public.local_dropship_store_products(source_product_id,vendor_id,product_id,markup_egp,supplier_cost_snapshot,sale_price_snapshot)
    values(v_source.id,v_vendor.id,v_product_id,p_markup_egp,v_source.supplier_cost_egp,p_sale_price) returning id into v_store_product_id;
  if jsonb_typeof(v_source.variants)='array' then
    for v_variant in select value from jsonb_array_elements(v_source.variants) loop
      v_variant_name:=coalesce(nullif(v_variant->>'key',''),nullif(v_variant->>'name',''),'خيار');
      v_variant_cost:=coalesce(nullif(v_variant->>'supplier_cost_egp','')::numeric,v_source.supplier_cost_egp);
      v_variant_price:=p_sale_price+(v_variant_cost-v_source.supplier_cost_egp);
      insert into public.product_variants(product_id,name,size,color,sku,barcode,price_delta,stock_quantity,is_available)
        values(v_product_id,jsonb_build_object('ar',v_variant_name,'en',v_variant_name),nullif(v_variant->>'size',''),nullif(v_variant->>'color',''),nullif(v_variant->>'sku',''),nullif(v_variant->>'barcode',''),v_variant_price-p_sale_price,coalesce(nullif(v_variant->>'stock_quantity','')::integer,v_source.manual_stock_quantity,0),coalesce((v_variant->>'is_available')::boolean,true)) returning id into v_variant_product_id;
      if v_variant_product_id is not null and nullif(v_variant->>'_id','') is not null then
        insert into public.local_dropship_store_product_variants(store_product_id,product_variant_id,external_variant_id,supplier_cost_snapshot,sale_price_snapshot,provider_available)
          values(v_store_product_id,v_variant_product_id,v_variant->>'_id',v_variant_cost,v_variant_price,coalesce((v_variant->>'is_available')::boolean,true));
      end if;
      v_variant_product_id:=null;
    end loop;
  end if;
  return v_product_id;
end;
$$;
revoke all on function public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid) from public,anon;
grant execute on function public.add_local_dropship_product_to_store(uuid,numeric,numeric,uuid) to authenticated;

create or replace function public.enqueue_local_dropship_order_item()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_link public.local_dropship_store_products%rowtype; v_source public.local_dropship_products%rowtype; v_order public.orders%rowtype; v_supplier_order_id uuid; v_external_variant_id text; v_supplier_cost numeric;
begin
  select * into v_link from public.local_dropship_store_products where product_id=new.product_id and source_status='active';
  if not found then return new; end if;
  select * into v_source from public.local_dropship_products where id=v_link.source_product_id;
  select * into v_order from public.orders where id=new.order_id;
  if v_source.id is null or v_order.id is null then return new; end if;
  if new.variant_id is not null then
    select external_variant_id,supplier_cost_snapshot into v_external_variant_id,v_supplier_cost from public.local_dropship_store_product_variants where product_variant_id=new.variant_id and store_product_id=v_link.id and provider_available;
    if v_external_variant_id is null then raise exception 'Supplier variant is no longer available' using errcode='23514'; end if;
  end if;
  if v_supplier_cost is null then v_supplier_cost:=v_link.supplier_cost_snapshot; end if;
  if lower(coalesce(v_order.payment_method::text,'')) in ('cash','cod','cash_on_delivery') and not exists(select 1 from public.local_dropship_providers where id=v_source.provider_id and customer_cod_supported) then
    raise exception 'Cash on delivery is not enabled for this local supplier' using errcode='23514';
  end if;
  insert into public.local_dropship_orders(order_id,vendor_id,provider_id,idempotency_key,status)
  values(v_order.id,v_order.vendor_id,v_source.provider_id,'order:'||v_order.id::text||':local:'||v_source.provider_id,'awaiting_dispatch')
  on conflict(order_id,provider_id) do update set updated_at=now()
  returning id into v_supplier_order_id;
  insert into public.local_dropship_order_items(supplier_order_id,order_item_id,source_product_id,external_product_id,external_variant_id,quantity,supplier_unit_cost,customer_unit_price)
  values(v_supplier_order_id,new.id,v_source.id,v_source.external_product_id,v_external_variant_id,new.quantity,v_supplier_cost,new.unit_price)
  on conflict(order_item_id) do nothing;
  update public.local_dropship_orders o set
    supplier_cost_total=(select coalesce(sum(i.supplier_unit_cost*i.quantity),0) from public.local_dropship_order_items i where i.supplier_order_id=o.id),
    customer_sales_total=(select coalesce(sum(i.customer_unit_price*i.quantity),0) from public.local_dropship_order_items i where i.supplier_order_id=o.id),updated_at=now()
  where o.id=v_supplier_order_id;
  insert into public.local_dropship_order_events(supplier_order_id,event_type,next_status,metadata)
    values(v_supplier_order_id,'order_item_received','awaiting_dispatch',jsonb_build_object('order_item_id',new.id,'provider_id',v_source.provider_id))
    on conflict do nothing;
  return new;
end;
$$;
revoke all on function public.enqueue_local_dropship_order_item() from public,anon,authenticated;
drop trigger if exists local_dropship_order_item_enqueue on public.order_items;
create trigger local_dropship_order_item_enqueue after insert on public.order_items for each row execute function public.enqueue_local_dropship_order_item();

create or replace function public.claim_local_dropship_order(p_order_id uuid,p_shipping_governorate_id text,p_shipping_city_id text,p_provider_total numeric,p_provider_commission numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_order public.local_dropship_orders%rowtype;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then
    raise exception 'Order management permission required' using errcode='42501';
  end if;
  if nullif(btrim(coalesce(p_shipping_governorate_id,'')),'') is null or nullif(btrim(coalesce(p_shipping_city_id,'')),'') is null or p_provider_total is null or p_provider_total<0 or p_provider_commission is null or p_provider_commission<0 then
    raise exception 'Provider order mapping and totals are required' using errcode='22023';
  end if;
  select * into v_order from public.local_dropship_orders where id=p_order_id for update;
  if not found then raise exception 'Supplier order was not found' using errcode='P0002'; end if;
  if v_order.external_order_id is not null or v_order.status in ('accepted','preparing','shipped','delivered','cancelled','returned') then
    raise exception 'Supplier order has already been accepted; duplicate send blocked' using errcode='23505';
  end if;
  if v_order.status not in ('awaiting_dispatch','failed') then raise exception 'Supplier order is not retryable' using errcode='23514'; end if;
  update public.local_dropship_orders set status='sending',attempt_count=attempt_count+1,shipping_governorate_id=btrim(p_shipping_governorate_id),shipping_city_id=btrim(p_shipping_city_id),provider_total=p_provider_total,provider_commission=p_provider_commission,last_error_code=null,updated_at=now() where id=p_order_id;
  insert into public.local_dropship_order_events(supplier_order_id,event_type,previous_status,next_status,metadata)
    values(p_order_id,'dispatch_claimed',v_order.status,'sending',jsonb_build_object('attempt',v_order.attempt_count+1));
  return p_order_id;
end;
$$;
revoke all on function public.claim_local_dropship_order(uuid,text,text,numeric,numeric) from public,anon;
grant execute on function public.claim_local_dropship_order(uuid,text,text,numeric,numeric) to authenticated;

create or replace function public.finish_local_dropship_order_dispatch(p_order_id uuid,p_external_order_id text,p_external_serial_number text,p_response_metadata jsonb default '{}'::jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then raise exception 'Order management permission required' using errcode='42501'; end if;
  if nullif(btrim(coalesce(p_external_order_id,'')),'') is null then raise exception 'External order id required' using errcode='22023'; end if;
  update public.local_dropship_orders set status='accepted',external_order_id=btrim(p_external_order_id),external_serial_number=nullif(btrim(coalesce(p_external_serial_number,'')),''),tracking_number=nullif(left(btrim(coalesce(p_response_metadata->>'tracking_number','')),180),''),tracking_url=case when length(coalesce(p_response_metadata->>'tracking_url','')) between 9 and 1500 and coalesce(p_response_metadata->>'tracking_url','') ~ '^https://[^[:space:]]+$' then p_response_metadata->>'tracking_url' else null end,response_metadata=coalesce(p_response_metadata,'{}'::jsonb),accepted_at=now(),updated_at=now(),last_error_code=null
  where id=p_order_id and status='sending' and external_order_id is null;
  if not found then raise exception 'Supplier order state changed; duplicate send blocked' using errcode='23505'; end if;
  insert into public.local_dropship_order_events(supplier_order_id,event_type,previous_status,next_status,external_event_id,metadata)
    values(p_order_id,'supplier_order_accepted','sending','accepted','accepted:'||p_order_id::text,coalesce(p_response_metadata,'{}'::jsonb)) on conflict do nothing;
  return true;
end;
$$;
revoke all on function public.finish_local_dropship_order_dispatch(uuid,text,text,jsonb) from public,anon;
grant execute on function public.finish_local_dropship_order_dispatch(uuid,text,text,jsonb) to authenticated;

create or replace function public.fail_local_dropship_order_dispatch(p_order_id uuid,p_safe_error_code text,p_uncertain boolean default true)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_status text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then raise exception 'Order management permission required' using errcode='42501'; end if;
  v_status:=case when p_uncertain then 'manual_review' else 'failed' end;
  update public.local_dropship_orders set status=v_status,last_error_code=left(coalesce(nullif(p_safe_error_code,''),'supplier_request_failed'),100),updated_at=now()
  where id=p_order_id and status='sending' and external_order_id is null;
  if not found then raise exception 'Supplier order state changed; retry blocked' using errcode='23505'; end if;
  insert into public.local_dropship_order_events(supplier_order_id,event_type,previous_status,next_status,metadata)
    values(p_order_id,'supplier_order_dispatch_failed','sending',v_status,jsonb_build_object('error_code',left(coalesce(nullif(p_safe_error_code,''),'supplier_request_failed'),100),'uncertain',p_uncertain));
  return true;
end;
$$;
revoke all on function public.fail_local_dropship_order_dispatch(uuid,text,boolean) from public,anon;
grant execute on function public.fail_local_dropship_order_dispatch(uuid,text,boolean) to authenticated;

create or replace function public.record_manual_local_dropship_acceptance(p_order_id uuid,p_external_order_id text,p_external_serial_number text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then raise exception 'Order management permission required' using errcode='42501'; end if;
  if nullif(btrim(coalesce(p_external_order_id,'')),'') is null then raise exception 'External order id required' using errcode='22023'; end if;
  update public.local_dropship_orders set status='accepted',external_order_id=btrim(p_external_order_id),external_serial_number=nullif(btrim(coalesce(p_external_serial_number,'')),''),accepted_at=now(),last_error_code=null,updated_at=now()
  where id=p_order_id and status='manual_review' and external_order_id is null;
  if not found then raise exception 'Supplier order is not awaiting manual confirmation' using errcode='23505'; end if;
  insert into public.local_dropship_order_events(supplier_order_id,event_type,previous_status,next_status,external_event_id,metadata)
    values(p_order_id,'manual_supplier_acceptance_confirmed','manual_review','accepted','manual-accepted:'||p_order_id::text,jsonb_build_object('confirmed_by',v_actor));
  return true;
end;
$$;
revoke all on function public.record_manual_local_dropship_acceptance(uuid,text,text) from public,anon;
grant execute on function public.record_manual_local_dropship_acceptance(uuid,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
