alter table public.products
  add column if not exists admin_deleted_at timestamptz,
  add column if not exists admin_deleted_by uuid;

create index if not exists products_visible_vendor_created_idx
  on public.products(vendor_id,created_at desc) where admin_deleted_at is null;

drop policy if exists products_hide_admin_removed on public.products;
create policy products_hide_admin_removed on public.products
  as restrictive for select to authenticated using (admin_deleted_at is null);

create or replace function public.guard_admin_removed_product()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  if tg_op='INSERT' then
    if new.admin_deleted_at is not null or new.admin_deleted_by is not null then
      raise exception 'Products cannot be created in the removed state' using errcode='42501';
    end if;
    return new;
  elsif tg_op='DELETE' then
    if old.admin_deleted_at is not null then
      raise exception 'Removed products are retained for historical records' using errcode='23514';
    end if;
    return old;
  end if;

  if old.admin_deleted_at is not null then
    raise exception 'Removed products cannot be changed' using errcode='23514';
  end if;
  if (new.admin_deleted_at is distinct from old.admin_deleted_at or new.admin_deleted_by is distinct from old.admin_deleted_by)
    and (
      not public.has_staff_permission('catalog.manage')
      or new.admin_deleted_at is null
      or new.admin_deleted_by is distinct from auth.uid()
    ) then
    raise exception 'Catalog permission required to remove a product' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_admin_removed_product() from public,anon,authenticated;
drop trigger if exists guard_admin_removed_product on public.products;
create trigger guard_admin_removed_product
before insert or update or delete on public.products
for each row execute function public.guard_admin_removed_product();

create or replace function public.admin_bulk_delete_products(
  p_product_ids uuid[] default null,
  p_delete_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_requested integer:=coalesce(cardinality(p_product_ids),0);
  v_total integer:=0;
  v_archived integer:=0;
  v_deleted integer:=0;
  v_already_deleted integer:=0;
  v_missing integer:=0;
begin
  p_delete_all:=coalesce(p_delete_all,false);
  if auth.uid() is null or not public.has_staff_permission('catalog.manage') then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_delete_all and public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required for deleting all products' using errcode='42501';
  end if;
  if p_delete_all and v_requested>0 then
    raise exception 'Product ids cannot be combined with delete all' using errcode='22023';
  end if;
  if not p_delete_all and (
    v_requested=0 or v_requested>500 or array_position(p_product_ids,null) is not null
  ) then
    raise exception 'Select between 1 and 500 valid products' using errcode='22023';
  end if;

  if not p_delete_all then
    select count(distinct id)::integer into v_requested from unnest(p_product_ids) requested(id);
    select v_requested-count(distinct p.id)::integer into v_missing
    from unnest(p_product_ids) requested(id)
    left join public.products p on p.id=requested.id;
    select count(distinct p.id)::integer into v_already_deleted
    from unnest(p_product_ids) requested(id)
    join public.products p on p.id=requested.id
    where p.admin_deleted_at is not null;
  end if;

  perform p.id
  from public.products p
  where p.admin_deleted_at is null and (p_delete_all or p.id=any(p_product_ids))
  order by p.id
  for update;
  get diagnostics v_total=row_count;

  select count(*)::integer into v_archived
  from public.products p
  where p.admin_deleted_at is null and (p_delete_all or p.id=any(p_product_ids))
    and (
      exists(select 1 from public.order_items oi where oi.product_id=p.id)
      or exists(select 1 from public.coupons c where c.product_id=p.id)
    );

  update public.products p
  set is_available=false,admin_deleted_at=now(),admin_deleted_by=auth.uid()
  where p.admin_deleted_at is null and (p_delete_all or p.id=any(p_product_ids))
    and (
      exists(select 1 from public.order_items oi where oi.product_id=p.id)
      or exists(select 1 from public.coupons c where c.product_id=p.id)
    );

  delete from public.cart_items ci
  using public.products p
  where ci.product_id=p.id and p.admin_deleted_at is null
    and (p_delete_all or p.id=any(p_product_ids))
    and not exists(select 1 from public.order_items oi where oi.product_id=p.id)
    and not exists(select 1 from public.coupons c where c.product_id=p.id);

  delete from public.products p
  where p.admin_deleted_at is null and (p_delete_all or p.id=any(p_product_ids))
    and not exists(select 1 from public.order_items oi where oi.product_id=p.id)
    and not exists(select 1 from public.coupons c where c.product_id=p.id);
  get diagnostics v_deleted=row_count;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'admin_products_bulk_removed','product',jsonb_build_object(
    'delete_all',p_delete_all,
    'requested_count',case when p_delete_all then v_total else v_requested end,
    'deleted_count',v_deleted,
    'archived_count',v_archived,
    'already_deleted_count',v_already_deleted,
    'missing_count',v_missing
  ));

  return jsonb_build_object(
    'deleted_count',v_deleted,
    'archived_count',v_archived,
    'already_deleted_count',v_already_deleted,
    'missing_count',v_missing
  );
end;
$$;
revoke all on function public.admin_bulk_delete_products(uuid[],boolean) from public,anon;
grant execute on function public.admin_bulk_delete_products(uuid[],boolean) to authenticated;

create or replace function public.get_merchant_dashboard_summary(p_vendor_id uuid,p_from timestamptz,p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,pg_temp
as $$
declare result jsonb;
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Store access required' using errcode='42501'; end if;
  if p_from>=p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  select jsonb_build_object(
    'orders_total',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.admin_deleted_at is null and o.created_at>=p_from and o.created_at<p_to),
    'orders_new',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.admin_deleted_at is null and o.status='pending' and o.created_at>=p_from and o.created_at<p_to),
    'orders_in_progress',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.admin_deleted_at is null and o.status in ('accepted','preparing','ready','out_for_delivery') and o.created_at>=p_from and o.created_at<p_to),
    'orders_completed',(select count(*) from public.orders o where o.vendor_id=p_vendor_id and o.admin_deleted_at is null and o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),
    'sales_delivered',coalesce((select sum(o.total_amount) from public.orders o where o.vendor_id=p_vendor_id and o.admin_deleted_at is null and o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),0),
    'payments_collected',coalesce((select sum(pay.amount) from public.payments pay join public.orders o on o.id=pay.order_id where o.vendor_id=p_vendor_id and o.admin_deleted_at is null and o.status not in ('cancelled','refunded') and pay.status='paid' and pay.created_at>=p_from and pay.created_at<p_to),0),
    'products_total',(select count(*) from public.products p where p.vendor_id=p_vendor_id and p.admin_deleted_at is null),
    'products_low_stock',(select count(*) from public.products p where p.vendor_id=p_vendor_id and p.admin_deleted_at is null and p.stock_quantity<=5 and exists (select 1 from public.vendors v where v.id=p.vendor_id and v.inventory_mode='tracked')),
    'products_unavailable',(select count(*) from public.products p join public.vendors v on v.id=p.vendor_id where p.vendor_id=p_vendor_id and p.admin_deleted_at is null and (not p.is_available or (v.inventory_mode='tracked' and p.stock_quantity<=0))),
    'customers_total',(select count(distinct o.customer_id) from public.orders o where o.vendor_id=p_vendor_id and o.admin_deleted_at is null)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_dashboard_summary(p_from timestamptz,p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,pg_temp
as $$
declare result jsonb;
begin
  if not public.is_admin() or not public.has_staff_permission('dashboard.view') then
    raise exception 'Dashboard access required' using errcode='42501';
  end if;
  if p_from>=p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  select jsonb_build_object(
    'orders_total',(select count(*) from public.parent_orders po where po.created_at>=p_from and po.created_at<p_to and exists(select 1 from public.orders o where o.parent_order_id=po.id and o.admin_deleted_at is null)),
    'orders_new',(select count(*) from public.orders o where o.admin_deleted_at is null and o.status='pending' and o.created_at>=p_from and o.created_at<p_to),
    'orders_in_progress',(select count(*) from public.orders o where o.admin_deleted_at is null and o.status in ('accepted','preparing','ready','out_for_delivery') and o.created_at>=p_from and o.created_at<p_to),
    'orders_completed',(select count(*) from public.orders o where o.admin_deleted_at is null and o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),
    'orders_cancelled',(select count(*) from public.orders o where o.admin_deleted_at is null and o.status in ('cancelled','refunded') and o.created_at>=p_from and o.created_at<p_to),
    'sales_delivered',coalesce((select sum(o.total_amount) from public.orders o where o.admin_deleted_at is null and o.status='delivered' and o.payment_status='paid' and o.created_at>=p_from and o.created_at<p_to),0),
    'customers_total',(select count(*) from public.profiles p where p.role='customer'),
    'merchants_total',(select count(*) from public.vendors),
    'merchants_pending',(select count(*) from public.vendors v where v.status='pending'),
    'stores_open',(select count(*) from public.vendors v where v.status='approved' and v.is_open),
    'products_total',(select count(*) from public.products p where p.admin_deleted_at is null),
    'products_unavailable',(select count(*) from public.products p join public.vendors v on v.id=p.vendor_id where p.admin_deleted_at is null and (not p.is_available or (v.inventory_mode='tracked' and p.stock_quantity<=0))),
    'payments_pending',(select count(*) from public.payments p join public.orders o on o.id=p.order_id where o.admin_deleted_at is null and p.status='pending' and p.created_at>=p_from and p.created_at<p_to),
    'payments_collected',coalesce((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where o.admin_deleted_at is null and p.status='paid' and o.status not in ('cancelled','refunded') and p.created_at>=p_from and p.created_at<p_to),0),
    'payments_pending_amount',coalesce((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where o.admin_deleted_at is null and p.status='pending' and p.created_at>=p_from and p.created_at<p_to),0)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_admin_dashboard_summary(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_dashboard_summary(timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_vendor_summary()
returns table(vendor_id uuid,product_count bigint,order_count bigint,delivered_order_count bigint,delivered_sales numeric)
language plpgsql
stable
security definer
set search_path=''
as $$
begin
  if not public.has_staff_permission('stores.manage') then
    raise exception 'Store management permission required' using errcode='42501';
  end if;
  return query
  with product_counts as (
    select p.vendor_id,count(*) as product_count
    from public.products p where p.admin_deleted_at is null group by p.vendor_id
  ), order_totals as (
    select o.vendor_id,count(*) as order_count,
      count(*) filter(where o.status='delivered') as delivered_order_count,
      coalesce(sum(o.total_amount*o.exchange_rate_to_base) filter(where o.status='delivered'),0) as delivered_sales
    from public.orders o where o.admin_deleted_at is null group by o.vendor_id
  )
  select v.id,coalesce(p.product_count,0),coalesce(o.order_count,0),
    coalesce(o.delivered_order_count,0),coalesce(o.delivered_sales,0)
  from public.vendors v
  left join product_counts p on p.vendor_id=v.id
  left join order_totals o on o.vendor_id=v.id
  order by v.created_at desc;
end;
$$;
revoke all on function public.get_admin_vendor_summary() from public,anon;
grant execute on function public.get_admin_vendor_summary() to authenticated;

create or replace function public.get_authorized_product_inventory(
  p_vendor_id uuid default null,
  p_product_ids uuid[] default null,
  p_stock_filter text default null
)
returns table(product_id uuid,vendor_id uuid,stock_quantity integer,inventory_mode text)
language plpgsql
security definer
set search_path=public,pg_temp
as $$
begin
  if p_stock_filter is not null and p_stock_filter not in ('out','low','in') then
    raise exception 'Invalid stock filter' using errcode='22023';
  end if;
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_vendor_id is not null then
    if not (
      public.owns_vendor(p_vendor_id) or public.is_admin()
      or public.has_staff_permission('inventory.manage')
      or public.has_staff_permission('catalog.manage')
      or public.has_staff_permission('stores.manage')
    ) then raise exception 'Store inventory access required' using errcode='42501'; end if;
  elsif not (
    public.is_admin() or public.has_staff_permission('inventory.manage')
    or public.has_staff_permission('catalog.manage')
  ) then raise exception 'Inventory access required' using errcode='42501'; end if;

  return query
  select p.id,p.vendor_id,p.stock_quantity,v.inventory_mode
  from public.products p join public.vendors v on v.id=p.vendor_id
  where p.admin_deleted_at is null
    and (p_vendor_id is null or p.vendor_id=p_vendor_id)
    and (p_product_ids is null or p.id=any(p_product_ids))
    and (
      p_stock_filter is null
      or (p_stock_filter='out' and p.stock_quantity=0)
      or (p_stock_filter='low' and p.stock_quantity between 1 and 5)
      or (p_stock_filter='in' and p.stock_quantity>0)
    );
end;
$$;
revoke all on function public.get_authorized_product_inventory(uuid,uuid[],text) from public,anon,service_role;
grant execute on function public.get_authorized_product_inventory(uuid,uuid[],text) to authenticated;

select pg_notify('pgrst','reload schema');
