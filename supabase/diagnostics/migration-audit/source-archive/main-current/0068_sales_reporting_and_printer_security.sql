-- Aggregate revenue only from delivered, paid orders. Keep filters and row
-- aggregation in Postgres so reports never download the full order history.
create or replace function public.get_merchant_sales_report(
  p_vendor_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_status text default null,
  p_payment_method text default null
) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if not public.owns_vendor(p_vendor_id) then
    raise exception 'Store access required' using errcode='42501';
  end if;
  if p_from >= p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  select jsonb_build_object(
    'orders_total', count(*),
    'orders_completed', count(*) filter (where o.status::text='delivered' and o.payment_status::text='paid'),
    'sales_confirmed', coalesce(sum(o.total_amount) filter (where o.status::text='delivered' and o.payment_status::text='paid'),0),
    'payments_collected', coalesce(sum(o.total_amount) filter (where o.payment_status::text='paid' and o.status::text not in ('cancelled','refunded')),0)
  ) into result
  from public.orders o
  where o.vendor_id=p_vendor_id
    and o.created_at>=p_from and o.created_at<p_to
    and (p_status is null or o.status::text=p_status)
    and (p_payment_method is null or o.payment_method::text=p_payment_method);
  return result;
end;
$$;
revoke all on function public.get_merchant_sales_report(uuid,timestamptz,timestamptz,text,text) from public,anon;
grant execute on function public.get_merchant_sales_report(uuid,timestamptz,timestamptz,text,text) to authenticated;

create or replace function public.get_merchant_dashboard_summary(p_vendor_id uuid,p_from timestamptz,p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Store access required' using errcode='42501'; end if;
  if p_from >= p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  select jsonb_build_object(
    'orders_total',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.created_at>=p_from and o.created_at<p_to),
    'orders_new',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.status='pending' and o.created_at>=p_from and o.created_at<p_to),
    'orders_in_progress',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.status in ('accepted','preparing','ready','out_for_delivery') and o.created_at>=p_from and o.created_at<p_to),
    'orders_completed',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),
    'sales_delivered',coalesce((select sum(o.total_amount) from public.orders o where o.vendor_id=p_vendor_id and o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),0),
    'payments_collected',coalesce((select sum(pay.amount) from public.payments pay join public.orders o on o.id=pay.order_id where o.vendor_id=p_vendor_id and o.status not in ('cancelled','refunded') and pay.status='paid' and pay.created_at>=p_from and pay.created_at<p_to),0),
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
  if p_from >= p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter (where o.status='delivered' and o.payment_status='paid'),0)::numeric as sales
    from public.orders o where o.vendor_id=p_vendor_id and o.created_at>=p_from and o.created_at<p_to group by 1
  ) select days.d,coalesce(totals.n,0),coalesce(totals.sales,0) from days left join totals on totals.d=days.d order by days.d;
end;
$$;
revoke all on function public.get_merchant_sales_series(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_sales_series(uuid,timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_dashboard_summary(p_from timestamptz, p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if not public.is_admin() or not public.has_staff_permission('dashboard.view') then
    raise exception 'Dashboard access required' using errcode='42501';
  end if;
  if p_from >= p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  select jsonb_build_object(
    'orders_total', (select count(*) from public.parent_orders o where o.created_at>=p_from and o.created_at<p_to),
    'orders_new', (select count(*) from public.orders o where o.status='pending' and o.created_at>=p_from and o.created_at<p_to),
    'orders_in_progress', (select count(*) from public.orders o where o.status in ('accepted','preparing','ready','out_for_delivery') and o.created_at>=p_from and o.created_at<p_to),
    'orders_completed', (select count(*) from public.orders o where o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),
    'orders_cancelled', (select count(*) from public.orders o where o.status in ('cancelled','refunded') and o.created_at>=p_from and o.created_at<p_to),
    'sales_delivered', coalesce((select sum(o.total_amount) from public.orders o where o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),0),
    'customers_total', (select count(*) from public.profiles p where p.role='customer'),
    'merchants_total', (select count(*) from public.vendors),
    'merchants_pending', (select count(*) from public.vendors v where v.status='pending'),
    'stores_open', (select count(*) from public.vendors v where v.status='approved' and v.is_open),
    'products_total', (select count(*) from public.products),
    'products_unavailable', (select count(*) from public.products p where not p.is_available or p.stock_quantity<=0),
    'payments_pending', (select count(*) from public.payments p where p.status='pending' and p.created_at>=p_from and p.created_at<p_to),
    'payments_collected', coalesce((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where p.status='paid' and o.status not in ('cancelled','refunded') and p.created_at>=p_from and p.created_at<p_to),0),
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
  if not public.is_admin() or not public.has_staff_permission('dashboard.view') then
    raise exception 'Dashboard access required' using errcode='42501';
  end if;
  if p_from >= p_to then raise exception 'Invalid date range'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter(where o.status='delivered' and o.payment_status='paid'),0)::numeric as sales
    from public.orders o where o.created_at>=p_from and o.created_at<p_to group by 1
  )
  select days.d,coalesce(totals.n,0),coalesce(totals.sales,0) from days left join totals on totals.d=days.d order by days.d;
end;
$$;
revoke all on function public.get_admin_sales_series(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_sales_series(timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_sales_summary(
  p_from timestamptz,
  p_to timestamptz,
  p_vendor_id uuid default null,
  p_status text default null,
  p_payment_method text default null
) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if not public.has_staff_permission('reports.view') then raise exception 'Report access required' using errcode='42501'; end if;
  if p_from >= p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  select jsonb_build_object(
    'orders_total', count(*),
    'orders_completed', count(*) filter (where o.status::text='delivered' and o.payment_status::text='paid'),
    'sales_confirmed', coalesce(sum(o.total_amount) filter (where o.status::text='delivered' and o.payment_status::text='paid'),0),
    'payments_collected', coalesce(sum(o.total_amount) filter (where o.payment_status::text='paid' and o.status::text not in ('cancelled','refunded')),0),
    'orders_cancelled', count(*) filter (where o.status::text in ('cancelled','refunded'))
  ) into result
  from public.orders o
  where o.created_at>=p_from and o.created_at<p_to
    and (p_vendor_id is null or o.vendor_id=p_vendor_id)
    and (p_status is null or o.status::text=p_status)
    and (p_payment_method is null or o.payment_method::text=p_payment_method);
  return result;
end;
$$;
revoke all on function public.get_admin_sales_summary(timestamptz,timestamptz,uuid,text,text) from public,anon;
grant execute on function public.get_admin_sales_summary(timestamptz,timestamptz,uuid,text,text) to authenticated;

create or replace function public.get_admin_sales_series_filtered(
  p_from timestamptz,
  p_to timestamptz,
  p_vendor_id uuid default null,
  p_status text default null,
  p_payment_method text default null
) returns table(day date,order_count bigint,confirmed_sales numeric)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.is_admin() or not public.has_staff_permission('reports.view') then
    raise exception 'Report access required' using errcode='42501';
  end if;
  if p_from >= p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,
      count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter(where o.status::text='delivered' and o.payment_status::text='paid'),0)::numeric as sales
    from public.orders o
    where o.created_at>=p_from and o.created_at<p_to
      and (p_vendor_id is null or o.vendor_id=p_vendor_id)
      and (p_status is null or o.status::text=p_status)
      and (p_payment_method is null or o.payment_method::text=p_payment_method)
    group by 1
  )
  select days.d,coalesce(totals.n,0),coalesce(totals.sales,0)
  from days left join totals on totals.d=days.d order by days.d;
end;
$$;
revoke all on function public.get_admin_sales_series_filtered(timestamptz,timestamptz,uuid,text,text) from public,anon;
grant execute on function public.get_admin_sales_series_filtered(timestamptz,timestamptz,uuid,text,text) to authenticated;

alter table public.printer_settings
  add column if not exists copies integer not null default 1,
  add column if not exists orientation text not null default 'portrait',
  add column if not exists show_customer boolean not null default true,
  add column if not exists show_barcode boolean not null default false,
  add column if not exists is_default boolean not null default true,
  add column if not exists auto_print boolean not null default false;

alter table public.printer_settings drop constraint if exists printer_settings_copies_check;
alter table public.printer_settings add constraint printer_settings_copies_check check (copies between 1 and 10);
alter table public.printer_settings drop constraint if exists printer_settings_orientation_check;
alter table public.printer_settings add constraint printer_settings_orientation_check check (orientation in ('portrait','landscape'));
alter table public.printer_settings drop constraint if exists printer_settings_paper_width_check;
alter table public.printer_settings add constraint printer_settings_paper_width_check check (paper_width_mm in (58,80,210));
revoke all on public.printer_settings from anon;
grant select,insert,update,delete on public.printer_settings to authenticated;

create or replace function public.get_merchant_internal_category_usage(p_vendor_id uuid)
returns table(category_id uuid,product_count bigint)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Store access required' using errcode='42501'; end if;
  return query
    select c.id,count(p.id)::bigint
    from public.vendor_product_categories c
    left join public.products p on p.vendor_product_category_id=c.id and p.vendor_id=c.vendor_id
    where c.vendor_id=p_vendor_id
    group by c.id;
end;
$$;
revoke all on function public.get_merchant_internal_category_usage(uuid) from public,anon;
grant execute on function public.get_merchant_internal_category_usage(uuid) to authenticated;
