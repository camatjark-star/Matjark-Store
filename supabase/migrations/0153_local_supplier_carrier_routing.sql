begin;

-- Supplier fulfilled catalog lines use carrier delivery and are never offered
-- to platform or store drivers. Merchant-owned products without supplier links
-- retain the merchant's existing driver mode and financial owner.
alter table public.orders drop constraint if exists orders_delivery_driver_type_check;
alter table public.orders add constraint orders_delivery_driver_type_check
  check (delivery_driver_type in ('platform','store','global','carrier'));
alter table public.orders drop constraint if exists orders_single_driver_type_check;
alter table public.orders add constraint orders_single_driver_type_check check (
  (delivery_driver_type in ('global','carrier') and driver_id is null and store_driver_id is null)
  or (delivery_driver_type='platform' and store_driver_id is null)
  or (delivery_driver_type='store' and driver_id is null)
);
alter table public.orders drop constraint if exists orders_fulfillment_delivery_mode_check;
alter table public.orders add constraint orders_fulfillment_delivery_mode_check check (
  (fulfillment_type='global' and delivery_driver_type='global')
  or (fulfillment_type='local' and delivery_driver_type in ('platform','store','carrier'))
);

create or replace function public.snapshot_vendor_delivery_driver_mode()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.fulfillment_type='global' then
    new.vendor_id:=null;
    new.local_store_id:=null;
    new.delivery_driver_type:='global';
    new.driver_id:=null;
    new.store_driver_id:=null;
  elsif new.vendor_id is not null and new.local_store_id is null then
    new.fulfillment_type:='local';
    if new.delivery_driver_type='carrier' then
      new.driver_id:=null;
      new.store_driver_id:=null;
    else
      select coalesce(v.delivery_driver_mode,'platform') into new.delivery_driver_type
        from public.vendors v where v.id=new.vendor_id;
      new.delivery_driver_type:=coalesce(new.delivery_driver_type,'platform');
    end if;
  elsif new.vendor_id is null and new.local_store_id is not null then
    new.fulfillment_type:='local';
    new.delivery_driver_type:='carrier';
    new.driver_id:=null;
    new.store_driver_id:=null;
  else
    raise exception 'Order catalog identity is invalid' using errcode='23514';
  end if;
  return new;
end;
$$;

-- Extend the production checkout function without replacing its existing
-- payment, delivery-fee, tax, inventory, coupon, or parent-order logic.
do $$
declare
  v_def text:=pg_get_functiondef('public.create_parent_order_with_options_local(uuid,text,text)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  if position('supplier_link.product_id=p.id' in v_def)=0 then
    v_old:=$old$    select p.vendor_id,c.vendor_id as cart_vendor_id,p.local_store_id,c.local_store_id as cart_local_store_id,
      c.coupon_id,coalesce(v.inventory_mode,'tracked') as inventory_mode,
      round(sum(ci.quantity*ci.unit_price),2) as subtotal,
      round(sum(ci.quantity*ci.unit_price*p.tax_rate/100),2) as tax
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.vendors v on v.id=p.vendor_id
    where c.user_id=v_customer
    group by p.vendor_id,c.vendor_id,p.local_store_id,c.local_store_id,c.coupon_id,coalesce(v.inventory_mode,'tracked')
    order by coalesce(p.vendor_id,p.local_store_id)$old$;
    if position(v_old in v_def)=0 then raise exception 'Checkout owner grouping changed; review migration 0153'; end if;
    v_def:=replace(v_def,v_old,$new$    select p.vendor_id,c.vendor_id as cart_vendor_id,p.local_store_id,c.local_store_id as cart_local_store_id,
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end as delivery_driver_type,
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then null::uuid else c.coupon_id end as coupon_id,
      coalesce(v.inventory_mode,'tracked') as inventory_mode,
      round(sum(ci.quantity*ci.unit_price),2) as subtotal,
      round(sum(ci.quantity*ci.unit_price*p.tax_rate/100),2) as tax
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.vendors v on v.id=p.vendor_id
    where c.user_id=v_customer
    group by p.vendor_id,c.vendor_id,p.local_store_id,c.local_store_id,
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end,
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then null::uuid else c.coupon_id end,
      coalesce(v.inventory_mode,'tracked')
    order by coalesce(p.vendor_id,p.local_store_id),
      case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
        where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end$new$);

    v_old:=$old$      select coalesce(round(sum(ci.quantity*ci.unit_price),2),0)
        into v_eligible_subtotal
      from public.cart_items ci
      join public.carts c on c.id=ci.cart_id
      join public.products p on p.id=ci.product_id
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
        and (v_coupon.category_id is null or p.category_id=v_coupon.category_id)
        and (v_coupon.product_id is null or p.id=v_coupon.product_id);$old$;
    if position(v_old in v_def)=0 then raise exception 'Checkout coupon eligibility changed; review migration 0153'; end if;
    v_def:=replace(v_def,v_old,$new$      select coalesce(round(sum(ci.quantity*ci.unit_price),2),0)
        into v_eligible_subtotal
      from public.cart_items ci
      join public.carts c on c.id=ci.cart_id
      join public.products p on p.id=ci.product_id
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
        and not exists(select 1 from public.local_dropship_store_products supplier_link
          where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
        and (v_coupon.category_id is null or p.category_id=v_coupon.category_id)
        and (v_coupon.product_id is null or p.id=v_coupon.product_id);$new$);

    v_old:=$old$    insert into public.orders(parent_order_id,customer_id,vendor_id,local_store_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_zone_id,coupon_id,coupon_code)
      values(v_parent_id,v_customer,v_vendor.vendor_id,v_vendor.local_store_id,p_address_id,'pending',v_payment,'pending',v_vendor.subtotal,v_vendor.tax,v_vendor_delivery,v_discount,v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,nullif(trim(p_notes),''),v_child_delivery_zone_id,case when v_vendor.coupon_id is not null then v_coupon.id else null end,case when v_vendor.coupon_id is not null then v_coupon.code else null end)$old$;
    if position(v_old in v_def)=0 then raise exception 'Checkout order insert changed; review migration 0153'; end if;
    v_def:=replace(v_def,v_old,$new$    insert into public.orders(parent_order_id,customer_id,vendor_id,local_store_id,delivery_driver_type,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_zone_id,coupon_id,coupon_code)
      values(v_parent_id,v_customer,v_vendor.vendor_id,v_vendor.local_store_id,v_vendor.delivery_driver_type,p_address_id,'pending',v_payment,'pending',v_vendor.subtotal,v_vendor.tax,v_vendor_delivery,v_discount,v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,nullif(trim(p_notes),''),v_child_delivery_zone_id,case when v_vendor.coupon_id is not null then v_coupon.id else null end,case when v_vendor.coupon_id is not null then v_coupon.code else null end)$new$);

    v_old:=$old$        and p.local_store_id is not distinct from v_vendor.local_store_id
    ), ranked as ($old$;
    if position(v_old in v_def)=0 then raise exception 'Checkout line grouping changed; review migration 0153'; end if;
    v_def:=replace(v_def,v_old,$new$        and p.local_store_id is not distinct from v_vendor.local_store_id
        and (case when p.local_store_id is not null or exists(select 1 from public.local_dropship_store_products supplier_link
          where supplier_link.product_id=p.id and supplier_link.vendor_id=p.vendor_id and supplier_link.source_status='active')
          then 'carrier' else coalesce(v.delivery_driver_mode,'platform') end)=v_vendor.delivery_driver_type
    ), ranked as ($new$);
    execute v_def;
  else
    if position('v_vendor.delivery_driver_type' in v_def)=0 then
      raise exception 'Checkout function has a partial carrier route; review migration 0153';
    end if;
  end if;
end;
$$;

-- Reject manual assignment and offers for platform storefront or supplier
-- carrier orders even if a stale dispatch row exists.
do $$
declare
  v_def text:=pg_get_functiondef('public.advance_platform_driver_dispatch(uuid)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  if position('carrier_fulfilled' in v_def)=0 then
    v_old:=$old$  if not found or v_order.delivery_driver_type<>'platform' or v_order.status in ('cancelled','delivered','refunded') then return 'cancelled'; end if;$old$;
    if position(v_old in v_def)=0 then raise exception 'Platform dispatch definition changed; review migration 0153'; end if;
    v_def:=replace(v_def,v_old,$new$  if not found then return 'cancelled'; end if;
  if v_order.delivery_driver_type='carrier' or v_order.vendor_id is null or v_order.local_store_id is not null then return 'carrier_fulfilled'; end if;
  if v_order.delivery_driver_type<>'platform' or v_order.status in ('cancelled','delivered','refunded') then return 'cancelled'; end if;$new$);
    execute v_def;
  end if;
end;
$$;

do $$
declare
  v_def text:=pg_get_functiondef('public.assign_order_driver(uuid,uuid)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  if position('v_order.vendor_id is null or v_order.local_store_id is not null' in v_def)=0 then
    v_old:=$old$  if not found or v_order.delivery_driver_type<>'platform' or v_order.admin_deleted_at is not null
     or v_order.status in ('cancelled','delivered','refunded','out_for_delivery') then$old$;
    if position(v_old in v_def)=0 then raise exception 'Manual driver assignment definition changed; review migration 0153'; end if;
    v_def:=replace(v_def,v_old,$new$  if not found or v_order.vendor_id is null or v_order.local_store_id is not null
     or v_order.delivery_driver_type<>'platform' or v_order.admin_deleted_at is not null
     or v_order.status in ('cancelled','delivered','refunded','out_for_delivery') then$new$);
    execute v_def;
  end if;
end;
$$;

do $$
declare
  v_def text:=pg_get_functiondef('public.respond_to_platform_driver_offer(uuid,text)'::regprocedure);
  v_old text;
begin
  v_def:=replace(v_def,E'\r\n',E'\n');
  if position('Only registered merchant store orders can be accepted by drivers' in v_def)=0 then
    v_old:=$old$  select * into v_order from public.orders where id=v_order_id for update;$old$;
    if position(v_old in v_def)=0 then raise exception 'Driver offer order lookup changed; review migration 0153'; end if;
    v_def:=replace(v_def,v_old,$new$  select * into v_order from public.orders where id=v_order_id for update;
  if not found or v_order.vendor_id is null or v_order.local_store_id is not null
    or v_order.delivery_driver_type<>'platform' then
    raise exception 'Only registered merchant store orders can be accepted by drivers' using errcode='42501';
  end if;$new$);
    execute v_def;
  end if;
end;
$$;

create or replace function public.get_my_platform_driver_offers()
returns table(offer_id uuid,order_id uuid,order_number text,store_name text,
  pickup_city text,pickup_region text,delivery_city text,expires_at timestamptz,offered_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or public.current_app_role()<>'driver'::public.user_role
    or not exists(select 1 from public.driver_profiles d where d.user_id=auth.uid() and d.driver_type='platform') then
    raise exception 'Platform driver account required' using errcode='42501';
  end if;
  return query
    select offer.id,o.id,o.order_number,v.business_name,v.city,v.region,a.city,offer.expires_at,offer.offered_at
    from public.driver_delivery_offers offer
    join public.orders o on o.id=offer.order_id
    join public.vendors v on v.id=o.vendor_id
    left join public.addresses a on a.id=o.address_id
    where offer.driver_id=auth.uid() and offer.status='offered' and offer.expires_at>now()
      and o.delivery_driver_type='platform' and o.driver_id is null
      and o.vendor_id is not null and o.local_store_id is null
      and o.status not in ('cancelled','delivered','refunded')
    order by offer.expires_at asc;
end;
$$;

create or replace function public.get_platform_driver_manual_queue()
returns table(order_id uuid,order_number text,vendor_id uuid,store_name text,city text,region text,
  created_at timestamptz,driver_id uuid,dispatch_status text,attempt_count integer)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then
    raise exception 'Driver management permission required' using errcode='42501';
  end if;
  return query
    select o.id,o.order_number,o.vendor_id,v.business_name,v.city,v.region,o.created_at,o.driver_id,
      coalesce(d.status,'manual_required'),coalesce(d.attempt_count,0)
    from public.orders o
    join public.vendors v on v.id=o.vendor_id
    left join public.platform_delivery_dispatches d on d.order_id=o.id
    where o.delivery_driver_type='platform' and o.status in ('accepted','preparing','ready')
      and o.vendor_id is not null and o.local_store_id is null
      and o.driver_id is null and o.admin_deleted_at is null
      and (d.order_id is null or d.status='manual_required')
    order by o.created_at asc limit 300;
end;
$$;
revoke all on function public.get_platform_driver_manual_queue() from public,anon;
grant execute on function public.get_platform_driver_manual_queue() to authenticated;

create or replace function public.get_my_local_supplier_order_tracking(p_order_id uuid)
returns table(provider_name text,shipping_status text,tracking_number text,tracking_url text,updated_at timestamptz)
language sql stable security definer set search_path='' as $$
  select coalesce(provider.display_name,supplier_order.provider_id),supplier_order.status,
    supplier_order.tracking_number,supplier_order.tracking_url,supplier_order.updated_at
  from public.local_dropship_orders supplier_order
  join public.orders customer_order on customer_order.id=supplier_order.order_id
  left join public.local_dropship_providers provider on provider.id=supplier_order.provider_id
  where customer_order.id=p_order_id and customer_order.customer_id=auth.uid()
    and customer_order.fulfillment_type='local' and customer_order.delivery_driver_type='carrier'
    and customer_order.admin_deleted_at is null
  order by supplier_order.created_at,supplier_order.id;
$$;
revoke all on function public.get_my_local_supplier_order_tracking(uuid) from public,anon;
grant execute on function public.get_my_local_supplier_order_tracking(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
