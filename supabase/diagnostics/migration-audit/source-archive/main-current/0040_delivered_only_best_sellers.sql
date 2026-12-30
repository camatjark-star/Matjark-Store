-- Public product popularity should reflect completed fulfillment, not pending
-- or rejected orders that may never result in a sale.
create or replace function public.get_best_selling_products(p_limit int default 8)
returns table (product_id uuid, units_sold bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select oi.product_id, sum(oi.quantity)::bigint
  from public.order_items oi
  join public.orders o on o.id = oi.order_id
  join public.products p on p.id = oi.product_id
  where p.is_available and o.status = 'delivered'
  group by oi.product_id
  order by sum(oi.quantity) desc
  limit greatest(1, least(coalesce(p_limit, 8), 24));
$$;

revoke all on function public.get_best_selling_products(int) from public;
grant execute on function public.get_best_selling_products(int) to anon, authenticated;
