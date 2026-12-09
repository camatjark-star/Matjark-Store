create or replace function public.get_admin_dashboard_summary(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  result jsonb;
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_from >= p_to then raise exception 'Invalid date range'; end if;
  select jsonb_build_object(
    'orders_total', (select count(*) from public.parent_orders o where o.created_at>=p_from and o.created_at<p_to),
    'orders_new', (select count(*) from public.orders o where o.status='pending' and o.created_at>=p_from and o.created_at<p_to),
    'orders_in_progress', (select count(*) from public.orders o where o.status in ('accepted','preparing','ready','out_for_delivery') and o.created_at>=p_from and o.created_at<p_to),
    'orders_completed', (select count(*) from public.orders o where o.status='delivered' and o.created_at>=p_from and o.created_at<p_to),
    'orders_cancelled', (select count(*) from public.orders o where o.status in ('cancelled','refunded') and o.created_at>=p_from and o.created_at<p_to),
    'sales_delivered', coalesce((select sum(o.total_amount) from public.orders o where o.status='delivered' and o.created_at>=p_from and o.created_at<p_to),0),
    'customers_total', (select count(*) from public.profiles p where p.role='customer'),
    'merchants_total', (select count(*) from public.vendors),
    'merchants_pending', (select count(*) from public.vendors v where v.status='pending'),
    'stores_open', (select count(*) from public.vendors v where v.status='approved' and v.is_open),
    'products_total', (select count(*) from public.products),
    'products_unavailable', (select count(*) from public.products p where not p.is_available or p.stock_quantity<=0),
    'payments_pending', (select count(*) from public.payments p where p.status='pending' and p.created_at>=p_from and p.created_at<p_to),
    'payments_collected', coalesce((select sum(p.amount) from public.payments p where p.status='paid' and p.created_at>=p_from and p.created_at<p_to),0),
    'payments_pending_amount', coalesce((select sum(p.amount) from public.payments p where p.status='pending' and p.created_at>=p_from and p.created_at<p_to),0)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_admin_dashboard_summary(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_dashboard_summary(timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_sales_series(p_from timestamptz, p_to timestamptz)
returns table(day date, order_count bigint, delivered_sales numeric)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_from >= p_to then raise exception 'Invalid date range'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to - interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter (where o.status='delivered'),0)::numeric as sales
    from public.orders o where o.created_at>=p_from and o.created_at<p_to group by 1
  ) select days.d,coalesce(totals.n,0),coalesce(totals.sales,0) from days left join totals on totals.d=days.d order by days.d;
end;
$$;
revoke all on function public.get_admin_sales_series(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_sales_series(timestamptz,timestamptz) to authenticated;
