-- Add per-store product categories and an immutable inventory movement ledger.
-- Existing platform categories and product assignments remain untouched.

create table if not exists public.vendor_product_categories (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  name jsonb not null,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, vendor_id)
);
create index if not exists vendor_product_categories_vendor_order_idx
  on public.vendor_product_categories(vendor_id, sort_order, created_at);
alter table public.vendor_product_categories enable row level security;
drop policy if exists vendor_product_categories_read on public.vendor_product_categories;
create policy vendor_product_categories_read on public.vendor_product_categories
  for select to anon, authenticated using (
    is_active and exists (select 1 from public.vendors v where v.id=vendor_id and v.status='approved')
    or public.is_admin() or public.owns_vendor(vendor_id)
  );
drop policy if exists vendor_product_categories_manage on public.vendor_product_categories;
create policy vendor_product_categories_manage on public.vendor_product_categories
  for all to authenticated using (public.is_admin() or public.owns_vendor(vendor_id))
  with check (public.is_admin() or public.owns_vendor(vendor_id));
grant select, insert, update, delete on public.vendor_product_categories to authenticated;
grant select on public.vendor_product_categories to anon;
drop trigger if exists vendor_product_categories_updated_at on public.vendor_product_categories;
create trigger vendor_product_categories_updated_at before update on public.vendor_product_categories
  for each row execute function public.set_updated_at();

alter table public.products add column if not exists vendor_product_category_id uuid;
create index if not exists products_vendor_internal_category_idx
  on public.products(vendor_id, vendor_product_category_id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname='products_internal_category_store_fkey') then
    alter table public.products add constraint products_internal_category_store_fkey
      foreign key (vendor_product_category_id, vendor_id)
      references public.vendor_product_categories(id, vendor_id) on delete set null (vendor_product_category_id);
  end if;
end $$;

create table if not exists public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  product_id uuid references public.products(id) on delete set null,
  vendor_id uuid references public.vendors(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  quantity_before integer not null,
  quantity_after integer not null,
  quantity_delta integer generated always as (quantity_after - quantity_before) stored,
  reason text not null default 'stock_adjustment',
  created_at timestamptz not null default now()
);
create index if not exists inventory_movements_vendor_date_idx
  on public.inventory_movements(vendor_id, created_at desc);
create index if not exists inventory_movements_product_date_idx
  on public.inventory_movements(product_id, created_at desc);
alter table public.inventory_movements enable row level security;
drop policy if exists inventory_movements_read on public.inventory_movements;
create policy inventory_movements_read on public.inventory_movements
  for select to authenticated using (public.is_admin() or public.owns_vendor(vendor_id));
grant select on public.inventory_movements to authenticated;
revoke insert, update, delete, truncate, references, trigger on public.inventory_movements from anon, authenticated;

create or replace function public.log_product_inventory_movement()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  movement_reason text;
begin
  if tg_op='INSERT' then
    if new.stock_quantity > 0 then
      insert into public.inventory_movements(product_id,vendor_id,actor_id,quantity_before,quantity_after,reason)
      values(new.id,new.vendor_id,auth.uid(),0,new.stock_quantity,'initial_stock');
    end if;
    return new;
  end if;
  if new.stock_quantity is distinct from old.stock_quantity then
    movement_reason := nullif(current_setting('matjark.inventory_reason',true),'');
    insert into public.inventory_movements(product_id,vendor_id,actor_id,quantity_before,quantity_after,reason)
    values(new.id,new.vendor_id,auth.uid(),old.stock_quantity,new.stock_quantity,
      coalesce(movement_reason,'stock_adjustment'));
  end if;
  return new;
end;
$$;
revoke all on function public.log_product_inventory_movement() from public, anon, authenticated;
drop trigger if exists products_inventory_movement_log on public.products;
create trigger products_inventory_movement_log after insert or update of stock_quantity on public.products
  for each row execute function public.log_product_inventory_movement();

comment on table public.vendor_product_categories is 'Merchant-defined categories scoped to one store; distinct from platform categories.';
comment on table public.inventory_movements is 'Append-only stock movement history captured by a database trigger.';
