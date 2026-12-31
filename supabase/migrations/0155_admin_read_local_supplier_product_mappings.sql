begin;

-- Admin visibility checks need to read the canonical supplier-to-store link.
-- Keep this mapping unavailable to customers and ordinary authenticated users.
alter table public.local_dropship_platform_store_products enable row level security;
grant select on table public.local_dropship_platform_store_products to authenticated;

drop policy if exists local_dropship_platform_store_products_admin_read
  on public.local_dropship_platform_store_products;
create policy local_dropship_platform_store_products_admin_read
  on public.local_dropship_platform_store_products
  for select to authenticated
  using (
    public.current_app_role() = 'super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage')
  );

notify pgrst, 'reload schema';
commit;
