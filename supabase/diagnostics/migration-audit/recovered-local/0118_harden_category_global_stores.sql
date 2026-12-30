begin;

-- Existing global rows are backfilled without changing supplier or product source data.
update public.products
set global_store_id = public.ensure_global_category_store(category_id)
where catalog_scope = 'global'
  and category_id is not null
  and (
    global_store_id is null
    or not exists (
      select 1
      from public.global_category_stores store
      where store.id = products.global_store_id
        and store.category_id = public.global_root_category_id(products.category_id)
    )
  );

alter table public.products
  drop constraint if exists products_global_store_scope_check;
alter table public.products
  add constraint products_global_store_scope_check
  check (
    (catalog_scope = 'local' and global_store_id is null)
    or (catalog_scope = 'global' and global_store_id is not null)
  ) not valid;

-- Validate against existing data so the constraint becomes a durable invariant.
do $$
begin
  if exists (
    select 1
    from public.products
    where (catalog_scope = 'local' and global_store_id is not null)
       or (catalog_scope = 'global' and global_store_id is null)
  ) then
    raise exception 'Cannot validate products_global_store_scope_check: unmatched global or local store scope rows exist'
      using errcode='23514';
  end if;
  alter table public.products validate constraint products_global_store_scope_check;
end $$;

create index if not exists global_category_stores_category_status_idx
  on public.global_category_stores(category_id,status);

create unique index if not exists global_product_source_provider_external_unique
  on public.global_product_sources(provider_id,external_product_id);

notify pgrst,'reload schema';

commit;
