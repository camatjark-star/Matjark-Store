drop policy if exists products_read_available on public.products;
create policy products_read_available on public.products for select
using (
  (is_available and exists (
    select 1 from public.vendors v
    where v.id=products.vendor_id and v.status='approved' and v.is_open
  ))
  or public.is_admin()
  or public.owns_vendor(vendor_id)
);

create or replace function public.require_open_vendor_for_order()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_admin() then return new; end if;
  if not exists (
    select 1 from public.vendors v
    where v.id=new.vendor_id and v.status='approved' and v.is_open
  ) then
    raise exception 'This store is currently closed or unavailable';
  end if;
  return new;
end;
$$;
drop trigger if exists trg_require_open_vendor_for_order on public.orders;
create trigger trg_require_open_vendor_for_order before insert on public.orders
for each row execute function public.require_open_vendor_for_order();
revoke all on function public.require_open_vendor_for_order() from public,anon,authenticated;
