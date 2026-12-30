create or replace function public.get_merchant_dashboard_summary(p_vendor_id uuid,p_from timestamptz,p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  result jsonb;
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Store access required' using errcode='42501'; end if;
  if p_from >= p_to then raise exception 'Invalid date range'; end if;
  select jsonb_build_object(
    'orders_total',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.created_at>=p_from and o.created_at<p_to),
    'orders_new',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.status='pending' and o.created_at>=p_from and o.created_at<p_to),
    'orders_in_progress',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.status in ('accepted','preparing','ready','out_for_delivery') and o.created_at>=p_from and o.created_at<p_to),
    'orders_completed',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.status='delivered' and o.created_at>=p_from and o.created_at<p_to),
    'sales_delivered',coalesce((select sum(o.total_amount) from public.orders o where o.vendor_id=p_vendor_id and o.status='delivered' and o.created_at>=p_from and o.created_at<p_to),0),
    'payments_collected',coalesce((select sum(pay.amount) from public.payments pay join public.orders o on o.id=pay.order_id where o.vendor_id=p_vendor_id and pay.status='paid' and pay.created_at>=p_from and pay.created_at<p_to),0),
    'products_total',(select count(*) from public.products p where p.vendor_id=p_vendor_id),
    'products_low_stock',(select count(*) from public.products p where p.vendor_id=p_vendor_id and p.stock_quantity<=5),
    'products_unavailable',(select count(*) from public.products p where p.vendor_id=p_vendor_id and (not p.is_available or p.stock_quantity<=0)),
    'customers_total',(select count(distinct o.customer_id) from public.orders o where o.vendor_id=p_vendor_id)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) to authenticated;

create or replace function public.get_merchant_sales_series(p_vendor_id uuid,p_from timestamptz,p_to timestamptz)
returns table(day date,order_count bigint,delivered_sales numeric)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Store access required' using errcode='42501'; end if;
  if p_from >= p_to then raise exception 'Invalid date range'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter (where o.status='delivered'),0)::numeric as sales
    from public.orders o where o.vendor_id=p_vendor_id and o.created_at>=p_from and o.created_at<p_to group by 1
  ) select days.d,coalesce(totals.n,0),coalesce(totals.sales,0) from days left join totals on totals.d=days.d order by days.d;
end;
$$;
revoke all on function public.get_merchant_sales_series(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_sales_series(uuid,timestamptz,timestamptz) to authenticated;
