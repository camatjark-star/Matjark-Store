begin;

create table if not exists public.codpartner_connections (
  id smallint primary key default 1 check (id = 1),
  enabled boolean not null default false,
  status text not null default 'not_configured'
    check (status in ('not_configured','connected','disconnected','error')),
  access_token_ciphertext text,
  refresh_token_ciphertext text,
  access_token_expires_at timestamptz,
  customer_country text,
  currency text,
  shipping_areas_synced_at timestamptz,
  last_tested_at timestamptz,
  last_sync_at timestamptz,
  last_error_code text,
  webhook_registered_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.codpartner_orders (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  kind text not null check (kind in ('lead','order')),
  status text not null default 'not_sent'
    check (status in ('not_sent','sending','succeeded','failed','uncertain','deleted')),
  external_reference text unique,
  external_id bigint,
  attempt_count integer not null default 0 check (attempt_count >= 0),
  last_attempt_at timestamptz,
  sent_at timestamptz,
  last_error_code text,
  order_status text,
  shipment_status text,
  fulfilled_at text,
  shipped_at text,
  delivered_at text,
  created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (order_id, kind)
);

create index if not exists codpartner_orders_status_updated_idx
  on public.codpartner_orders(status, updated_at desc);
create index if not exists codpartner_orders_external_reference_idx
  on public.codpartner_orders(external_reference)
  where external_reference is not null;

create table if not exists public.codpartner_webhook_events (
  id uuid primary key default gen_random_uuid(),
  event_hash text not null unique,
  external_reference text not null,
  order_status text not null,
  shipment_status text not null,
  fulfilled_at text,
  shipped_at text,
  delivered_at text,
  payload jsonb not null,
  processing_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create index if not exists codpartner_webhook_events_reference_received_idx
  on public.codpartner_webhook_events(external_reference, received_at desc);

create table if not exists public.codpartner_shipping_areas (
  country_name text not null,
  city_name text not null,
  zones jsonb not null default '[]'::jsonb,
  fetched_at timestamptz not null default now(),
  primary key (country_name, city_name, fetched_at),
  check (jsonb_typeof(zones) = 'array')
);
create index if not exists codpartner_shipping_areas_snapshot_idx
  on public.codpartner_shipping_areas(fetched_at desc, country_name, city_name);

create table if not exists public.codpartner_shipping_mappings (
  internal_country text not null,
  internal_city text not null,
  partner_country text not null,
  partner_city text not null,
  partner_zone text,
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (internal_country, internal_city)
);

create index if not exists codpartner_shipping_mappings_partner_idx
  on public.codpartner_shipping_mappings(partner_country, partner_city);

create table if not exists public.codpartner_sync_logs (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.orders(id) on delete set null,
  operation text not null check (operation in ('connection_test','order','lead_create','lead_update','lead_delete','webhook_register','webhook_delete','shipping_sync')),
  outcome text not null check (outcome in ('success','failure','uncertain')),
  error_code text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists codpartner_sync_logs_created_idx
  on public.codpartner_sync_logs(created_at desc);
create index if not exists codpartner_sync_logs_order_created_idx
  on public.codpartner_sync_logs(order_id, created_at desc)
  where order_id is not null;

alter table public.codpartner_connections enable row level security;
alter table public.codpartner_orders enable row level security;
alter table public.codpartner_webhook_events enable row level security;
alter table public.codpartner_shipping_areas enable row level security;
alter table public.codpartner_shipping_mappings enable row level security;
alter table public.codpartner_sync_logs enable row level security;

revoke all on public.codpartner_connections from anon, authenticated;
revoke all on public.codpartner_orders from anon, authenticated;
revoke all on public.codpartner_webhook_events from anon, authenticated;
revoke all on public.codpartner_shipping_areas from anon, authenticated;
revoke all on public.codpartner_shipping_mappings from anon, authenticated;
revoke all on public.codpartner_sync_logs from anon, authenticated;

commit;
