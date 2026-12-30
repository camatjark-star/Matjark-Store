drop policy if exists products_read_available on public.products;
create policy products_read_available on public.products for select
using (
  (
    is_available
    and exists (
      select 1
      from public.vendors v
      where v.id = products.vendor_id
        and v.status = 'approved'
    )
  )
  or public.is_admin()
  or public.owns_vendor(vendor_id)
);
