begin;

create table if not exists public.local_dropship_platform_store_variants (
  id uuid primary key default gen_random_uuid(),
  source_product_id uuid not null references public.local_dropship_products(id) on delete restrict,
  product_variant_id uuid not null unique references public.product_variants(id) on delete cascade,
  external_variant_id text not null,
  supplier_cost_snapshot numeric(14,2) not null check (supplier_cost_snapshot>=0),
  sale_price_snapshot numeric(14,2) not null check (sale_price_snapshot>0),
  provider_available boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(source_product_id,external_variant_id)
);

create index if not exists local_dropship_platform_store_variants_source_idx
  on public.local_dropship_platform_store_variants(source_product_id,provider_available);

alter table public.local_dropship_platform_store_variants enable row level security;
revoke all on public.local_dropship_platform_store_variants from public,anon,authenticated;
grant all on public.local_dropship_platform_store_variants to service_role;

commit;
