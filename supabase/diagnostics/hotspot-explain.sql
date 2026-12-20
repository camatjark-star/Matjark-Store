\timing on
\x on

-- Read-only diagnostic template. Run against an isolated Staging database.
-- Replace <uuid> and route filters from synthetic test fixtures.

explain (analyze, buffers, verbose, settings)
select id,slug,name,images,price,discount_price,in_stock,vendor_id,category_id
from public.products
where is_available=true
  and vendor_id is not null
order by created_at desc,id asc
limit 60;

explain (analyze, buffers, verbose, settings)
select oi.product_id,sum(oi.quantity)::bigint
from public.order_items oi
join public.orders o on o.id=oi.order_id
join public.products p on p.id=oi.product_id
where p.is_available
  and o.status='delivered'
  and o.admin_deleted_at is null
group by oi.product_id
order by sum(oi.quantity) desc
limit 24;

explain (analyze, buffers, verbose, settings)
select id,name,images,price,discount_price,in_stock,vendor_id
from public.products
where is_available=true
  and is_featured=true
order by created_at desc,id asc
limit 60;

explain (analyze, buffers, verbose, settings)
select id,title,body,data,is_read,created_at
from public.notifications
where user_id=auth.uid()
  and is_archived=false
order by created_at desc
limit 6;

explain (analyze, buffers, verbose, settings)
select count(*)
from public.notifications
where user_id=auth.uid()
  and is_archived=false
  and is_read=false;
