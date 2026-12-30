alter table public.orders
  add column if not exists admin_deleted_at timestamptz,
  add column if not exists admin_deleted_by uuid references public.profiles(id) on delete set null;

create index if not exists orders_visible_vendor_created_idx
  on public.orders(vendor_id,created_at desc) where admin_deleted_at is null;
create index if not exists orders_visible_customer_created_idx
  on public.orders(customer_id,created_at desc) where admin_deleted_at is null;

drop policy if exists orders_hide_admin_removed on public.orders;
create policy orders_hide_admin_removed on public.orders
  as restrictive for select to authenticated using (admin_deleted_at is null);
drop policy if exists orders_hide_admin_removed_update on public.orders;
create policy orders_hide_admin_removed_update on public.orders
  as restrictive for update to authenticated
  using (admin_deleted_at is null) with check (admin_deleted_at is null);

drop policy if exists parent_orders_hide_admin_removed on public.parent_orders;
create policy parent_orders_hide_admin_removed on public.parent_orders
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.parent_order_id=parent_orders.id and o.admin_deleted_at is null
  ));

drop policy if exists order_items_hide_admin_removed on public.order_items;
create policy order_items_hide_admin_removed on public.order_items
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id=order_items.order_id and o.admin_deleted_at is null
  ));

drop policy if exists payments_hide_admin_removed on public.payments;
create policy payments_hide_admin_removed on public.payments
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id=payments.order_id and o.admin_deleted_at is null
  ));

drop policy if exists invoices_hide_admin_removed on public.invoices;
create policy invoices_hide_admin_removed on public.invoices
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id=invoices.order_id and o.admin_deleted_at is null
  ));

drop policy if exists delivery_tracking_hide_admin_removed on public.delivery_tracking;
create policy delivery_tracking_hide_admin_removed on public.delivery_tracking
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id=delivery_tracking.order_id and o.admin_deleted_at is null
  ));

drop policy if exists order_status_history_hide_admin_removed on public.order_status_history;
create policy order_status_history_hide_admin_removed on public.order_status_history
  as restrictive for select to authenticated
  using (exists (
    select 1 from public.orders o
    where o.id=order_status_history.order_id and o.admin_deleted_at is null
  ));

create or replace function public.prevent_removed_order_mutation()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  if tg_table_name='orders' then
    if tg_op='INSERT' and (new.admin_deleted_at is not null or new.admin_deleted_by is not null) then
      raise exception 'Orders cannot be created in the removed state' using errcode='42501';
    end if;
    if tg_op='UPDATE' and old.admin_deleted_at is not null then
      raise exception 'Removed orders cannot be changed' using errcode='23514';
    end if;
    if tg_op='UPDATE' and new.admin_deleted_at is distinct from old.admin_deleted_at
      and (public.current_app_role()<>'super_admin'::public.user_role or new.admin_deleted_by is distinct from auth.uid()) then
      raise exception 'Only a super administrator can remove an order' using errcode='42501';
    end if;
  end if;
  if tg_table_name='payments' then
    if tg_op='UPDATE' and exists (
      select 1 from public.orders o
      where o.id=coalesce(new.order_id,old.order_id) and o.admin_deleted_at is not null
    ) then
      raise exception 'Payments for removed orders cannot be changed' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.prevent_removed_order_mutation() from public,anon,authenticated;
drop trigger if exists prevent_removed_order_mutation on public.orders;
create trigger prevent_removed_order_mutation
before insert or update on public.orders
for each row execute function public.prevent_removed_order_mutation();
drop trigger if exists prevent_removed_payment_mutation on public.payments;
create trigger prevent_removed_payment_mutation
before update on public.payments
for each row execute function public.prevent_removed_order_mutation();

create or replace function public.admin_delete_order(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_order public.orders%rowtype;
  v_reversed_net numeric(14,2):=0;
  v_reversal_count integer:=0;
begin
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_order_id is null then
    raise exception 'Order id is required' using errcode='22023';
  end if;

  select * into v_order from public.orders where id=p_order_id for update;
  if not found then return jsonb_build_object('status','missing'); end if;
  if v_order.admin_deleted_at is not null then
    return jsonb_build_object('status','deleted','changed',false,'reversed_net_amount',0);
  end if;

  with eligible as (
    select e.*
    from public.merchant_ledger_entries e
    where e.order_id=v_order.id and e.entry_type='order_accrual'
      and not exists (
        select 1 from public.merchant_ledger_entries r where r.reversal_of=e.id
      )
    for update
  ), reversals as (
    insert into public.merchant_ledger_entries(
      vendor_id,order_id,entry_type,gross_amount,commission_amount,fee_amount,net_amount,currency,
      commission_rate,reference,notes,reversal_of,created_by,effective_at,exchange_rate_to_base,
      payment_method,collection_party,refund_party,commission_basis,order_value,tax_amount,
      delivery_amount,service_fee_amount,component_policy,idempotency_key
    )
    select e.vendor_id,e.order_id,'reversal',e.gross_amount,e.commission_amount,e.fee_amount,-e.net_amount,e.currency,
      e.commission_rate,'REV-'||e.id::text,'Order removed from customer, merchant, and administration views',
      e.id,auth.uid(),now(),e.exchange_rate_to_base,e.payment_method,e.collection_party,e.refund_party,
      e.commission_basis,e.order_value,e.tax_amount,e.delivery_amount,e.service_fee_amount,e.component_policy,
      'admin-remove-order:'||e.order_id::text||':'||e.id::text
    from eligible e
    on conflict do nothing
    returning net_amount,exchange_rate_to_base
  )
  select coalesce(round(-sum(net_amount*exchange_rate_to_base),2),0),count(*)::integer
  into v_reversed_net,v_reversal_count
  from reversals;

  update public.orders
  set admin_deleted_at=now(),admin_deleted_by=auth.uid()
  where id=v_order.id;

  update public.support_tickets
  set order_id=null
  where order_id=v_order.id;

  delete from public.notifications n
  where n.order_id=v_order.id
    or n.data->>'order_id'=v_order.id::text
    or exists (
      select 1 from public.payments p
      where p.order_id=v_order.id and n.data->>'payment_id'=p.id::text
    );

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'admin_order_removed','order',v_order.id,jsonb_build_object(
    'order_number',v_order.order_number,
    'vendor_id',v_order.vendor_id,
    'reversed_net_entitlement',v_reversed_net,
    'reversal_count',v_reversal_count
  ));

  return jsonb_build_object(
    'status','deleted',
    'changed',true,
    'reversed_net_amount',v_reversed_net,
    'reversal_count',v_reversal_count
  );
end;
$$;
revoke all on function public.admin_delete_order(uuid) from public,anon;
grant execute on function public.admin_delete_order(uuid) to authenticated;

create or replace function public.admin_bulk_delete_orders(
  p_order_ids uuid[] default null,
  p_delete_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_requested integer:=coalesce(cardinality(p_order_ids),0);
  v_deleted integer:=0;
  v_deleted_payments integer:=0;
  v_already_deleted integer:=0;
  v_missing integer:=0;
  v_order_payment_count integer:=0;
  v_order_id uuid;
  v_result jsonb;
begin
  p_delete_all:=coalesce(p_delete_all,false);
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_delete_all and v_requested>0 then
    raise exception 'Order ids cannot be combined with delete all' using errcode='22023';
  end if;
  if not p_delete_all and (
    v_requested=0 or v_requested>500 or array_position(p_order_ids,null) is not null
  ) then
    raise exception 'Select between 1 and 500 valid orders' using errcode='22023';
  end if;

  if not p_delete_all then
    select count(distinct id)::integer into v_requested from unnest(p_order_ids) requested(id);
    select v_requested-count(distinct o.id)::integer into v_missing
    from unnest(p_order_ids) requested(id)
    left join public.orders o on o.id=requested.id;
  end if;

  for v_order_id in
    select o.id from public.orders o
    where o.admin_deleted_at is null and (p_delete_all or o.id=any(p_order_ids))
    order by o.created_at desc,o.id
  loop
    perform o.id from public.orders o where o.id=v_order_id for update;
    select count(*)::integer into v_order_payment_count
    from public.payments p where p.order_id=v_order_id;
    v_result:=public.admin_delete_order(v_order_id);
    if coalesce((v_result->>'changed')::boolean,false) then
      v_deleted:=v_deleted+1;
      v_deleted_payments:=v_deleted_payments+v_order_payment_count;
    end if;
  end loop;

  if not p_delete_all then
    select count(distinct o.id)::integer into v_already_deleted
    from unnest(p_order_ids) requested(id)
    join public.orders o on o.id=requested.id
    where o.admin_deleted_at is not null;
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'admin_orders_bulk_removed','order',jsonb_build_object(
    'delete_all',p_delete_all,
    'requested_count',case when p_delete_all then v_deleted else v_requested end,
    'removed_count',v_deleted,
    'already_removed_count',v_already_deleted,
    'hidden_payment_count',v_deleted_payments,
    'missing_count',v_missing
  ));

  return jsonb_build_object(
    'deleted_count',v_deleted,
    'deleted_payment_count',v_deleted_payments,
    'already_deleted_count',v_already_deleted,
    'protected_count',0,
    'missing_count',v_missing
  );
end;
$$;
revoke all on function public.admin_bulk_delete_orders(uuid[],boolean) from public,anon;
grant execute on function public.admin_bulk_delete_orders(uuid[],boolean) to authenticated;

create or replace function public.admin_bulk_delete_payments(
  p_payment_ids uuid[] default null,
  p_delete_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_requested integer:=coalesce(cardinality(p_payment_ids),0);
  v_missing integer:=0;
  v_order_ids uuid[];
  v_result jsonb;
begin
  p_delete_all:=coalesce(p_delete_all,false);
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_delete_all and v_requested>0 then
    raise exception 'Payment ids cannot be combined with delete all' using errcode='22023';
  end if;
  if not p_delete_all and (
    v_requested=0 or v_requested>500 or array_position(p_payment_ids,null) is not null
  ) then
    raise exception 'Select between 1 and 500 valid payments' using errcode='22023';
  end if;

  if not p_delete_all then
    select count(distinct id)::integer into v_requested from unnest(p_payment_ids) requested(id);
    select v_requested-count(distinct p.id)::integer into v_missing
    from unnest(p_payment_ids) requested(id)
    left join public.payments p on p.id=requested.id;
  end if;

  select coalesce(array_agg(distinct p.order_id),'{}'::uuid[])
  into v_order_ids
  from public.payments p
  join public.orders o on o.id=p.order_id
  where (p_delete_all and o.admin_deleted_at is null)
     or (not p_delete_all and p.id=any(p_payment_ids));

  if cardinality(v_order_ids)=0 then
    v_result:=jsonb_build_object(
      'deleted_count',0,'deleted_payment_count',0,'already_deleted_count',0,
      'protected_count',0,'missing_count',v_missing
    );
  else
    v_result:=public.admin_bulk_delete_orders(v_order_ids,false);
    v_result:=jsonb_set(v_result,'{missing_count}',
      to_jsonb(coalesce((v_result->>'missing_count')::integer,0)+v_missing),true);
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'admin_payments_bulk_removed','payment',jsonb_build_object(
    'delete_all',p_delete_all,
    'requested_count',case when p_delete_all then cardinality(v_order_ids) else v_requested end,
    'removed_payment_count',coalesce((v_result->>'deleted_payment_count')::integer,0),
    'already_removed_order_count',coalesce((v_result->>'already_deleted_count')::integer,0),
    'missing_count',coalesce((v_result->>'missing_count')::integer,0)
  ));

  return v_result;
end;
$$;
revoke all on function public.admin_bulk_delete_payments(uuid[],boolean) from public,anon;
grant execute on function public.admin_bulk_delete_payments(uuid[],boolean) to authenticated;

create or replace function public.get_admin_payments_page(
  p_status text default 'all',p_page integer default 1,p_page_size integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $$
declare
  v_total bigint;
  v_page integer:=greatest(1,least(coalesce(p_page,1),10000));
  v_size integer:=greatest(1,least(coalesce(p_page_size,25),100));
  v_items jsonb;
begin
  if not public.has_staff_permission('payments.manage') then
    raise exception 'Payment review permission required' using errcode='42501';
  end if;
  if p_status is null or p_status not in ('all','pending','paid','failed','refunded') then
    raise exception 'Invalid payment status' using errcode='22023';
  end if;
  select count(*) into v_total
  from public.payments p join public.orders o on o.id=p.order_id
  where o.admin_deleted_at is null and (p_status='all' or p.status::text=p_status);
  select coalesce(jsonb_agg(to_jsonb(page_rows) order by page_rows.created_at desc),'[]'::jsonb)
  into v_items
  from (
    select p.id,p.order_id,o.order_number,o.status::text as order_status,p.method::text as method,
      p.status::text as status,p.collection_party,p.amount,p.currency,p.provider_reference,p.receipt_path,
      p.receipt_submitted_at,p.collected_at,p.refunded_at,p.refund_party,
      jsonb_strip_nulls(jsonb_build_object('review_note',p.raw_response->'review_note',
        'refund_reason',p.raw_response->'refund_reason','refund_reference',p.raw_response->'refund_reference')) as raw_response,
      p.created_at
    from public.payments p join public.orders o on o.id=p.order_id
    where o.admin_deleted_at is null and (p_status='all' or p.status::text=p_status)
    order by p.created_at desc
    limit v_size offset (v_page-1)*v_size
  ) page_rows;
  return jsonb_build_object('total_count',v_total,'items',v_items);
end;
$$;
revoke all on function public.get_admin_payments_page(text,integer,integer) from public,anon;
grant execute on function public.get_admin_payments_page(text,integer,integer) to authenticated;

create or replace function public.get_admin_order_customer_contacts(p_order_ids uuid[])
returns table(order_id uuid,customer_name text,customer_email text,customer_phone text)
language sql
stable
security definer
set search_path=''
as $$
  select o.id,p.full_name,p.email,p.phone
  from public.orders o join public.profiles p on p.id=o.customer_id
  where o.id=any(coalesce(p_order_ids,array[]::uuid[]))
    and o.admin_deleted_at is null and public.is_active_account()
    and (public.is_admin() or public.has_staff_permission('orders.manage'));
$$;
revoke all on function public.get_admin_order_customer_contacts(uuid[]) from public,anon;
grant execute on function public.get_admin_order_customer_contacts(uuid[]) to authenticated;

create or replace function public.get_merchant_order_customer_contacts(p_order_ids uuid[])
returns table(order_id uuid,customer_name text,customer_email text,customer_phone text)
language sql
stable
security definer
set search_path=''
as $$
  select o.id,p.full_name,p.email,p.phone
  from public.orders o
  join public.vendors v on v.id=o.vendor_id
  join public.profiles p on p.id=o.customer_id
  where o.id=any(coalesce(p_order_ids,array[]::uuid[]))
    and o.admin_deleted_at is null and v.owner_id=auth.uid()
    and v.status='approved'::public.approval_status and public.is_active_account();
$$;
revoke all on function public.get_merchant_order_customer_contacts(uuid[]) from public,anon;
grant execute on function public.get_merchant_order_customer_contacts(uuid[]) to authenticated;

create or replace function public.get_merchant_sales_report(
  p_vendor_id uuid,p_from timestamptz,p_to timestamptz,p_status text default null,p_payment_method text default null
)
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
    'orders_total',count(*),
    'orders_completed',count(*) filter(where o.status::text='delivered' and o.payment_status::text='paid'),
    'sales_confirmed',coalesce(sum(o.total_amount) filter(where o.status::text='delivered' and o.payment_status::text='paid'),0),
    'payments_collected',coalesce(sum(o.total_amount) filter(where o.payment_status::text='paid' and o.status::text not in ('cancelled','refunded')),0)
  ) into result
  from public.orders o
  where o.vendor_id=p_vendor_id and o.admin_deleted_at is null
    and o.created_at>=p_from and o.created_at<p_to
    and (p_status is null or o.status::text=p_status)
    and (p_payment_method is null or o.payment_method::text=p_payment_method);
  return result;
end;
$$;
revoke all on function public.get_merchant_sales_report(uuid,timestamptz,timestamptz,text,text) from public,anon;
grant execute on function public.get_merchant_sales_report(uuid,timestamptz,timestamptz,text,text) to authenticated;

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
    'products_total',(select count(*) from public.products p where p.vendor_id=p_vendor_id),
    'products_low_stock',(select count(*) from public.products p where p.vendor_id=p_vendor_id and p.stock_quantity<=5 and exists (select 1 from public.vendors v where v.id=p.vendor_id and v.inventory_mode='tracked')),
    'products_unavailable',(select count(*) from public.products p where p.vendor_id=p_vendor_id and (not p.is_available or p.stock_quantity<=0)),
    'customers_total',(select count(distinct o.customer_id) from public.orders o where o.vendor_id=p_vendor_id and o.admin_deleted_at is null)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) to authenticated;

create or replace function public.get_merchant_sales_series(p_vendor_id uuid,p_from timestamptz,p_to timestamptz)
returns table(day date,order_count bigint,delivered_sales numeric)
language plpgsql
stable
security definer
set search_path=public,pg_temp
as $$
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Store access required' using errcode='42501'; end if;
  if p_from>=p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter(where o.status='delivered' and o.payment_status='paid'),0)::numeric as sales
    from public.orders o
    where o.vendor_id=p_vendor_id and o.admin_deleted_at is null and o.created_at>=p_from and o.created_at<p_to
    group by 1
  )
  select days.d,coalesce(totals.n,0),coalesce(totals.sales,0)
  from days left join totals on totals.d=days.d order by days.d;
end;
$$;
revoke all on function public.get_merchant_sales_series(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_sales_series(uuid,timestamptz,timestamptz) to authenticated;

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
    'products_total',(select count(*) from public.products),
    'products_unavailable',(select count(*) from public.products p join public.vendors v on v.id=p.vendor_id where not p.is_available or (v.inventory_mode='tracked' and p.stock_quantity<=0)),
    'payments_pending',(select count(*) from public.payments p join public.orders o on o.id=p.order_id where o.admin_deleted_at is null and p.status='pending' and p.created_at>=p_from and p.created_at<p_to),
    'payments_collected',coalesce((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where o.admin_deleted_at is null and p.status='paid' and o.status not in ('cancelled','refunded') and p.created_at>=p_from and p.created_at<p_to),0),
    'payments_pending_amount',coalesce((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where o.admin_deleted_at is null and p.status='pending' and p.created_at>=p_from and p.created_at<p_to),0)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_admin_dashboard_summary(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_dashboard_summary(timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_sales_series(p_from timestamptz,p_to timestamptz)
returns table(day date,order_count bigint,delivered_sales numeric)
language plpgsql
stable
security definer
set search_path=public,pg_temp
as $$
begin
  if not public.is_admin() or not public.has_staff_permission('dashboard.view') then
    raise exception 'Dashboard access required' using errcode='42501';
  end if;
  if p_from>=p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter(where o.status='delivered' and o.payment_status='paid'),0)::numeric as sales
    from public.orders o
    where o.admin_deleted_at is null and o.created_at>=p_from and o.created_at<p_to
    group by 1
  )
  select days.d,coalesce(totals.n,0),coalesce(totals.sales,0)
  from days left join totals on totals.d=days.d order by days.d;
end;
$$;
revoke all on function public.get_admin_sales_series(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_sales_series(timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_sales_summary(
  p_from timestamptz,p_to timestamptz,p_vendor_id uuid default null,p_status text default null,p_payment_method text default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path=public,pg_temp
as $$
declare result jsonb;
begin
  if not public.is_admin() or not public.has_staff_permission('reports.view') then
    raise exception 'Report access required' using errcode='42501';
  end if;
  if p_from>=p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  select jsonb_build_object(
    'orders_total',count(*),
    'orders_completed',count(*) filter(where o.status::text='delivered' and o.payment_status::text='paid'),
    'sales_confirmed',coalesce(sum(o.total_amount) filter(where o.status::text='delivered' and o.payment_status::text='paid'),0),
    'payments_collected',coalesce(sum(o.total_amount) filter(where o.payment_status::text='paid' and o.status::text not in ('cancelled','refunded')),0),
    'orders_cancelled',count(*) filter(where o.status::text in ('cancelled','refunded'))
  ) into result
  from public.orders o
  where o.admin_deleted_at is null and o.created_at>=p_from and o.created_at<p_to
    and (p_vendor_id is null or o.vendor_id=p_vendor_id)
    and (p_status is null or o.status::text=p_status)
    and (p_payment_method is null or o.payment_method::text=p_payment_method);
  return result;
end;
$$;
revoke all on function public.get_admin_sales_summary(timestamptz,timestamptz,uuid,text,text) from public,anon;
grant execute on function public.get_admin_sales_summary(timestamptz,timestamptz,uuid,text,text) to authenticated;

create or replace function public.get_admin_sales_series_filtered(
  p_from timestamptz,p_to timestamptz,p_vendor_id uuid default null,p_status text default null,p_payment_method text default null
)
returns table(day date,order_count bigint,confirmed_sales numeric)
language plpgsql
stable
security definer
set search_path=public,pg_temp
as $$
begin
  if not public.is_admin() or not public.has_staff_permission('reports.view') then
    raise exception 'Report access required' using errcode='42501';
  end if;
  if p_from>=p_to then raise exception 'Invalid date range' using errcode='22023'; end if;
  return query
  with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter(where o.status::text='delivered' and o.payment_status::text='paid'),0)::numeric as sales
    from public.orders o
    where o.admin_deleted_at is null and o.created_at>=p_from and o.created_at<p_to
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
    select p.vendor_id,count(*) as product_count from public.products p group by p.vendor_id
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

create or replace function public.get_best_selling_products(p_limit int default 8)
returns table(product_id uuid,units_sold bigint)
language sql
stable
security definer
set search_path=''
as $$
  select oi.product_id,sum(oi.quantity)::bigint
  from public.order_items oi
  join public.orders o on o.id=oi.order_id
  join public.products p on p.id=oi.product_id
  where p.is_available and o.status='delivered' and o.admin_deleted_at is null
  group by oi.product_id
  order by sum(oi.quantity) desc
  limit greatest(1,least(coalesce(p_limit,8),24));
$$;
revoke all on function public.get_best_selling_products(int) from public;
grant execute on function public.get_best_selling_products(int) to anon,authenticated;

create or replace function public.get_invoice_archive_queue(p_limit integer default 10)
returns table(invoice_id uuid)
language sql
stable
security definer
set search_path=''
as $$
  select i.id
  from public.invoices i
  join public.orders o on o.id=i.order_id
  where i.archived_at is null and o.admin_deleted_at is null
  order by i.created_at
  limit greatest(1,least(coalesce(p_limit,10),100));
$$;
revoke all on function public.get_invoice_archive_queue(integer) from public,anon,authenticated;
grant execute on function public.get_invoice_archive_queue(integer) to service_role;

select pg_notify('pgrst','reload schema');
