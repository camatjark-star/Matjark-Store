begin;

-- Reconcile global product stock from purchasable variants. This does not
-- change historical variant IDs or source records.
update public.products product
set stock_quantity=variant_stock.stock,
    updated_at=now()
from (
  select pv.product_id, sum(greatest(pv.stock_quantity,0))::integer as stock
  from public.product_variants pv
  group by pv.product_id
) variant_stock
where product.id=variant_stock.product_id
  and product.catalog_scope='global';

update public.global_product_sources source
set synced_stock=(
      select sum(greatest(pv.stock_quantity,0))::integer
      from public.product_variants pv
      where pv.product_id=source.product_id
    ),
    updated_at=now()
where source.product_id in (
  select id from public.products where catalog_scope='global'
)
and exists (
  select 1 from public.product_variants pv
  where pv.product_id=source.product_id
);

-- ETA values are optional. Only null values receive the existing UI defaults.
update public.products
set global_eta_days_min=7,
    updated_at=now()
where catalog_scope='global'
  and global_eta_days_min is null;

update public.products
set global_eta_days_max=30,
    updated_at=now()
where catalog_scope='global'
  and global_eta_days_max is null;

create or replace function public.sync_global_variant_stock()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
declare v_product_id uuid;
begin
  v_product_id:=coalesce(new.product_id,old.product_id);
  if exists (
    select 1
    from public.products product
    where product.id=v_product_id
      and product.catalog_scope='global'
  ) then
    update public.products product
    set stock_quantity=coalesce((
          select sum(greatest(pv.stock_quantity,0))::integer
          from public.product_variants pv
          where pv.product_id=v_product_id
        ),0),
        updated_at=now()
    where product.id=v_product_id;

    update public.global_product_sources source
    set synced_stock=coalesce((
          select sum(greatest(pv.stock_quantity,0))::integer
          from public.product_variants pv
          where pv.product_id=v_product_id
        ),0),
        updated_at=now()
    where source.product_id=v_product_id;
  end if;
  return coalesce(new,old);
end;
$$;

drop trigger if exists sync_global_variant_stock_insert on public.product_variants;
create trigger sync_global_variant_stock_insert
after insert on public.product_variants
for each row execute function public.sync_global_variant_stock();

drop trigger if exists sync_global_variant_stock_update on public.product_variants;
create trigger sync_global_variant_stock_update
after update of stock_quantity,is_available on public.product_variants
for each row execute function public.sync_global_variant_stock();

drop trigger if exists sync_global_variant_stock_delete on public.product_variants;
create trigger sync_global_variant_stock_delete
after delete on public.product_variants
for each row execute function public.sync_global_variant_stock();

notify pgrst,'reload schema';
commit;
