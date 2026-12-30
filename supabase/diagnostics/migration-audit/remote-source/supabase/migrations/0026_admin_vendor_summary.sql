create or replace function public.get_admin_vendor_summary()
returns table(vendor_id uuid,product_count bigint,order_count bigint,delivered_sales numeric)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return query
  select v.id,
    (select count(*) from public.products p where p.vendor_id=v.id),
    (select count(*) from public.orders o where o.vendor_id=v.id),
    coalesce((select sum(o.total_amount) from public.orders o where o.vendor_id=v.id and o.status='delivered'),0)::numeric
  from public.vendors v
  order by v.created_at desc;
end;
$$;
revoke all on function public.get_admin_vendor_summary() from public,anon;
grant execute on function public.get_admin_vendor_summary() to authenticated;
