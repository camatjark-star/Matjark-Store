CREATE OR REPLACE FUNCTION public.create_parent_order_with_options_local(p_address_id uuid, p_notes text DEFAULT NULL::text, p_payment_method text DEFAULT 'cash'::text)
 RETURNS TABLE(parent_order_id uuid, order_number text, total_amount numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_customer uuid := auth.uid();
  v_parent_id uuid;
  v_parent_subtotal numeric(12,2) := 0;
  v_parent_tax numeric(12,2) := 0;
  v_order_number text;
  v_subtotal numeric(12,2);
  v_tax numeric(12,2);
  v_total numeric(12,2);
  v_vendor record;
  v_coupon public.coupons%rowtype;
  v_zone public.delivery_zones%rowtype;
  v_order_id uuid;
  v_expected int;
  v_updated int;
  v_expected_tracked int;
  v_discount numeric(12,2);
  v_eligible_subtotal numeric(12,2);
  v_parent_discount numeric(12,2) := 0;
  v_parent_delivery numeric(12,2) := 0;
  v_vendor_delivery numeric(12,2);
  v_payment public.payment_method;
  v_payment_enabled boolean;
  v_shipping_enabled boolean;
  v_default_fee numeric(12,2);
  v_global_free_enabled boolean;
  v_global_free_minimum numeric(12,2);
  v_shipping_payer text;
  v_shipping_fee_mode text := 'single_per_order';
  v_global_max_orders_per_day integer := 0;
  v_single_delivery_zone_id uuid;
  v_single_delivery_zone_found boolean := false;
  v_single_delivery_fee numeric(12,2) := 0;
  v_single_delivery_assigned boolean := false;
  v_child_delivery_zone_id uuid;
  v_minimum_order numeric(12,2);
  v_city text;
  v_coupon_codes jsonb := '[]'::jsonb;
  v_capacity int;
begin
  if v_customer is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_payment_method not in ('cash','vodafone_cash','instapay') then raise exception 'Unsupported payment method'; end if;
  v_payment := p_payment_method::public.payment_method;
  select coalesce((s.value #>> '{}')::boolean,false) into v_payment_enabled
    from public.app_settings s where s.key='payments.'||p_payment_method||'.enabled';
  if not coalesce(v_payment_enabled,false) then raise exception 'Payment method is disabled'; end if;

  select a.city into v_city from public.addresses a where a.id=p_address_id and a.user_id=v_customer;
  if not found then raise exception 'A valid delivery address is required'; end if;
  select count(*)::int into v_expected from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer;
  if v_expected=0 then raise exception 'Your cart is empty'; end if;

  perform c.id from public.carts c where c.user_id=v_customer for update;
  perform ci.id from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer order by ci.id for update of ci;
  -- Re-run the BEFORE trigger so totals use current server-side product,
  -- discount and option prices, and source and stock are checked again.
  update public.cart_items item set unit_price=item.unit_price
    from public.carts cart where cart.id=item.cart_id and cart.user_id=v_customer;
  perform v.id
    from public.vendors v
    where exists (
      select 1
      from public.cart_items ci
      join public.carts c on c.id=ci.cart_id
      join public.products p on p.id=ci.product_id
      where c.user_id=v_customer and p.vendor_id=v.id
    )
    order by v.id
    for update of v;
  perform p.id from public.products p join public.cart_items ci on ci.product_id=p.id join public.carts c on c.id=ci.cart_id
    where c.user_id=v_customer order by p.id for update of p;

  update public.cart_items ci
  set unit_price=ci.unit_price
  from public.carts c
  where ci.cart_id=c.id and c.user_id=v_customer;

  if exists(
    select 1
    from public.cart_items ci
    join public.carts c on c.id=ci.cart_id
    join public.products p on p.id=ci.product_id
    join public.vendors v on v.id=p.vendor_id
    where c.user_id=v_customer
      and (
        not p.is_available
        or c.vendor_id<>p.vendor_id
        or v.status<>'approved'
        or not v.is_open
        or (v.inventory_mode='tracked' and p.stock_quantity<ci.quantity)
      )
  ) then
    raise exception 'A cart item is unavailable, belongs to another store, or lacks stock';
  end if;

  select round(sum(ci.quantity * ci.unit_price),2),
    round(sum(ci.quantity * ci.unit_price * p.tax_rate/100),2)
    into v_subtotal,v_tax from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id where c.user_id=v_customer;
  v_subtotal:=coalesce(v_subtotal,0); v_tax:=coalesce(v_tax,0);
  select coalesce((value #>> '{}')::numeric,0) into v_minimum_order from public.app_settings where key='orders.minimum_order_amount';
  if v_subtotal < coalesce(v_minimum_order,0) then raise exception 'Order does not meet the minimum amount'; end if;

  select coalesce((value #>> '{}')::boolean,true) into v_shipping_enabled from public.app_settings where key='shipping.enabled';
  select coalesce((value #>> '{}')::numeric,0) into v_default_fee from public.app_settings where key='shipping.default_fee';
  select coalesce((value #>> '{}')::boolean,false) into v_global_free_enabled from public.app_settings where key='shipping.free_shipping_enabled';
  select coalesce((value #>> '{}')::numeric,0) into v_global_free_minimum from public.app_settings where key='shipping.free_shipping_minimum';
  select coalesce(value #>> '{}','customer') into v_shipping_payer from public.app_settings where key='shipping.paid_by';
  v_default_fee:=greatest(0,coalesce(v_default_fee,0));
  v_global_free_minimum:=greatest(0,coalesce(v_global_free_minimum,0));
  select coalesce(value #>> '{}','single_per_order') into v_shipping_fee_mode from public.app_settings where key='shipping.delivery_fee_mode';
  if v_shipping_fee_mode not in ('single_per_order','per_store') then raise exception 'Unsupported delivery fee mode'; end if;
  select coalesce((value #>> '{}')::integer,0) into v_global_max_orders_per_day from public.app_settings where key='shipping.max_orders_per_day';
  v_global_max_orders_per_day:=greatest(0,coalesce(v_global_max_orders_per_day,0));

  if coalesce(v_shipping_enabled,true) and v_shipping_fee_mode='single_per_order' then
    select z.* into v_zone from public.delivery_zones z
    where z.is_active and z.vendor_id is null
      and lower(trim(coalesce(z.polygon->>'city',z.name)))=lower(trim(v_city))
    order by z.id limit 1;
    v_single_delivery_zone_found:=found;
    v_single_delivery_zone_id:=case when v_single_delivery_zone_found then v_zone.id else null end;
    v_single_delivery_fee:=case when v_single_delivery_zone_found then v_zone.fee else v_default_fee end;
    if v_single_delivery_zone_found then
      if v_subtotal<coalesce(v_zone.min_order_amount,0) then raise exception 'Order does not meet the delivery zone minimum'; end if;
      if v_zone.max_orders_per_day is not null and v_zone.max_orders_per_day>0 then
        select count(*)::int into v_capacity from public.orders o where o.delivery_zone_id=v_zone.id and o.created_at>=date_trunc('day',now()) and o.status not in ('cancelled','refunded');
        if v_capacity>=v_zone.max_orders_per_day then raise exception 'Delivery zone has reached its daily order limit'; end if;
      end if;
      if v_zone.free_shipping_minimum is not null and v_subtotal>=v_zone.free_shipping_minimum then v_single_delivery_fee:=0; end if;
    end if;
    if coalesce(v_global_free_enabled,false) and v_subtotal>=v_global_free_minimum then v_single_delivery_fee:=0; end if;
    if v_shipping_payer in ('platform','merchant') then v_single_delivery_fee:=0; end if;
  else
    v_single_delivery_fee:=0;
  end if;
  v_single_delivery_fee:=greatest(0,coalesce(v_single_delivery_fee,0));

  if coalesce(v_shipping_enabled,true) and v_global_max_orders_per_day>0 then
    select count(*)::int into v_capacity from public.parent_orders po
    where po.created_at>=date_trunc('day',now()) and po.status not in ('cancelled','refunded');
    if v_capacity>=v_global_max_orders_per_day then raise exception 'Daily delivery order limit reached'; end if;
  end if;

  insert into public.parent_orders as po(customer_id,address_id,payment_method,status,subtotal,tax_amount,delivery_fee,total_amount,discount_amount,notes)
    values(v_customer,p_address_id,v_payment,'pending',v_subtotal,v_tax,0,v_subtotal+v_tax,0,nullif(trim(p_notes),''))
    returning po.id,po.order_number into v_parent_id,v_order_number;

  for v_vendor in
    select p.vendor_id,c.vendor_id as cart_vendor_id,p.local_store_id,c.local_store_id as cart_local_store_id,
      c.coupon_id,coalesce(v.inventory_mode,'tracked') as inventory_mode,
      round(sum(ci.quantity*ci.unit_price),2) as subtotal,
      round(sum(ci.quantity*ci.unit_price*p.tax_rate/100),2) as tax
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.vendors v on v.id=p.vendor_id
    where c.user_id=v_customer
    group by p.vendor_id,c.vendor_id,p.local_store_id,c.local_store_id,c.coupon_id,coalesce(v.inventory_mode,'tracked')
    order by coalesce(p.vendor_id,p.local_store_id)
  loop
    if v_vendor.vendor_id is distinct from v_vendor.cart_vendor_id
      or v_vendor.local_store_id is distinct from v_vendor.cart_local_store_id
      or (v_vendor.vendor_id is not null and v_vendor.local_store_id is not null) then
      raise exception 'Cart store does not match its products';
    end if;
    v_parent_subtotal:=v_parent_subtotal+v_vendor.subtotal;
    v_parent_tax:=v_parent_tax+v_vendor.tax;
    v_discount:=0;
    if v_vendor.coupon_id is not null then
      select * into v_coupon from public.coupons where id=v_vendor.coupon_id for update;
      if not found or not v_coupon.is_active or v_coupon.vendor_id is distinct from v_vendor.vendor_id
        or v_coupon.starts_at>now() or (v_coupon.ends_at is not null and v_coupon.ends_at<=now())
        or (v_coupon.usage_limit is not null and v_coupon.used_count>=v_coupon.usage_limit) then
        raise exception 'Coupon is expired, inactive, exhausted, or not assigned to this store';
      end if;
      select coalesce(round(sum(ci.quantity*ci.unit_price),2),0)
        into v_eligible_subtotal
      from public.cart_items ci
      join public.carts c on c.id=ci.cart_id
      join public.products p on p.id=ci.product_id
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
        and (v_coupon.category_id is null or p.category_id=v_coupon.category_id)
        and (v_coupon.product_id is null or p.id=v_coupon.product_id);
      if v_eligible_subtotal<=0 then raise exception 'Coupon has no eligible products in this cart'; end if;
      if v_eligible_subtotal<coalesce(v_coupon.min_order_amount,0) then raise exception 'Order does not meet the coupon minimum'; end if;
      if v_coupon.per_customer_limit is not null and (select count(*) from public.coupon_usages u where u.coupon_id=v_coupon.id and u.user_id=v_customer)>=v_coupon.per_customer_limit then
        raise exception 'Coupon customer usage limit reached';
      end if;
      v_discount:=case when v_coupon.discount_type='percentage' then round(v_eligible_subtotal*v_coupon.discount_value/100,2) else least(v_eligible_subtotal,v_coupon.discount_value) end;
      if v_coupon.max_discount_amount is not null then v_discount:=least(v_discount,v_coupon.max_discount_amount); end if;
      v_discount:=least(v_eligible_subtotal,greatest(0,v_discount));
      update public.coupons set used_count=used_count+1 where id=v_coupon.id;
      insert into public.coupon_usages(coupon_id,user_id,parent_order_id,vendor_id,discount_amount)
        values(v_coupon.id,v_customer,v_parent_id,v_vendor.vendor_id,v_discount);
      v_parent_discount:=v_parent_discount+v_discount;
      v_coupon_codes:=v_coupon_codes||jsonb_build_array(jsonb_build_object('vendor_id',v_vendor.vendor_id,'code',v_coupon.code,'discount',v_discount));
    end if;

    v_zone:=null;
    v_child_delivery_zone_id:=null;
    if v_shipping_fee_mode='single_per_order' then
      -- Keep the aggregate parent total equal to its child payments by posting the one shared fee once.
      if not v_single_delivery_assigned then
        v_vendor_delivery:=v_single_delivery_fee;
        v_child_delivery_zone_id:=v_single_delivery_zone_id;
        v_single_delivery_assigned:=true;
      else
        v_vendor_delivery:=0;
      end if;
    else
      if coalesce(v_shipping_enabled,true) then
        select z.* into v_zone from public.delivery_zones z
        where z.is_active and lower(trim(coalesce(z.polygon->>'city',z.name)))=lower(trim(v_city))
          and (z.vendor_id=v_vendor.vendor_id or z.vendor_id is null)
        order by (z.vendor_id=v_vendor.vendor_id) desc,z.id limit 1;
        v_vendor_delivery:=case when found then v_zone.fee else v_default_fee end;
        if found then
          if v_vendor.subtotal<coalesce(v_zone.min_order_amount,0) then raise exception 'Order does not meet the delivery zone minimum'; end if;
          if v_zone.max_orders_per_day is not null and v_zone.max_orders_per_day>0 then
            select count(*)::int into v_capacity from public.orders o where o.delivery_zone_id=v_zone.id and o.created_at>=date_trunc('day',now()) and o.status not in ('cancelled','refunded');
            if v_capacity>=v_zone.max_orders_per_day then raise exception 'Delivery zone has reached its daily order limit'; end if;
          end if;
          if v_zone.free_shipping_minimum is not null and v_vendor.subtotal>=v_zone.free_shipping_minimum then v_vendor_delivery:=0; end if;
          v_child_delivery_zone_id:=v_zone.id;
        end if;
        if coalesce(v_global_free_enabled,false) and v_vendor.subtotal>=v_global_free_minimum then v_vendor_delivery:=0; end if;
        if v_shipping_payer in ('platform','merchant') then v_vendor_delivery:=0; end if;
      else
        v_vendor_delivery:=0;
      end if;
    end if;
    v_vendor_delivery:=greatest(0,coalesce(v_vendor_delivery,0));
    v_parent_delivery:=v_parent_delivery+v_vendor_delivery;

    insert into public.orders(parent_order_id,customer_id,vendor_id,local_store_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_zone_id,coupon_id,coupon_code)
      values(v_parent_id,v_customer,v_vendor.vendor_id,v_vendor.local_store_id,p_address_id,'pending',v_payment,'pending',v_vendor.subtotal,v_vendor.tax,v_vendor_delivery,v_discount,v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,nullif(trim(p_notes),''),v_child_delivery_zone_id,case when v_vendor.coupon_id is not null then v_coupon.id else null end,case when v_vendor.coupon_id is not null then v_coupon.code else null end)
      returning id into v_order_id;

    with item_base as (
      select p.id,p.name,ci.quantity,ci.variant_id,
        coalesce(vr.name->>'ar',vr.name->>'en',null) as variant_name,
        ci.unit_price as unit_price,
        ci.quantity*ci.unit_price*p.tax_rate/100 as raw_item_tax,
        round(ci.quantity*ci.unit_price,2) as base_amount,
        (v_vendor.coupon_id is not null and (v_coupon.category_id is null or p.category_id=v_coupon.category_id) and (v_coupon.product_id is null or p.id=v_coupon.product_id)) as coupon_eligible,
        (coalesce(v.inventory_mode,'tracked')='tracked') as inventory_tracked
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      left join public.vendors v on v.id=p.vendor_id
      left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id and vr.is_available
      where c.user_id=v_customer
        and p.vendor_id is not distinct from v_vendor.vendor_id
        and p.local_store_id is not distinct from v_vendor.local_store_id
    ), ranked as (
      select *,row_number() over(order by case when coupon_eligible then 0 else 1 end,id,variant_id) as eligible_row_num,
        count(*) filter(where coupon_eligible) over() as eligible_count,
        row_number() over(order by id,variant_id) as tax_row_num
      from item_base
    ), provisional as (
      select *,case
        when not coupon_eligible then 0
        when eligible_row_num=eligible_count then v_discount-coalesce(sum(case when coupon_eligible then round(v_discount*base_amount/nullif(v_eligible_subtotal,0),2) else 0 end) over(order by eligible_row_num rows between unbounded preceding and 1 preceding),0)
        else round(v_discount*base_amount/nullif(v_eligible_subtotal,0),2)
      end as item_discount,
        round(sum(raw_item_tax) over(order by tax_row_num rows between unbounded preceding and current row),2)
          -coalesce(round(sum(raw_item_tax) over(order by tax_row_num rows between unbounded preceding and 1 preceding),2),0) as allocated_tax
      from ranked
    )
    insert into public.order_items(order_id,product_id,variant_id,variant_name,product_name,quantity,unit_price,tax_amount,discount_amount,total_amount,inventory_tracked)
    select v_order_id,id,variant_id,variant_name,name,quantity,unit_price,allocated_tax,item_discount,round(base_amount+allocated_tax-item_discount,2),inventory_tracked from provisional;

    insert into public.payments(order_id,method,status,amount,currency)
      values(v_order_id,v_payment,'pending',v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,'EGP');
  end loop;

  v_total:=v_parent_subtotal+v_parent_tax+v_parent_delivery-v_parent_discount;
  update public.parent_orders set subtotal=v_parent_subtotal,tax_amount=v_parent_tax,discount_amount=v_parent_discount,delivery_fee=v_parent_delivery,total_amount=v_total,coupon_codes=v_coupon_codes where id=v_parent_id;
  update public.products p set stock_quantity=p.stock_quantity-grouped.quantity
    from (
      select ci.product_id,sum(ci.quantity)::int as quantity
      from public.cart_items ci
      join public.carts c on c.id=ci.cart_id
      join public.products item on item.id=ci.product_id
      join public.vendors v on v.id=item.vendor_id
      where c.user_id=v_customer and v.inventory_mode='tracked'
      group by ci.product_id
    ) grouped
    where p.id=grouped.product_id and p.stock_quantity>=grouped.quantity and p.is_available;
  get diagnostics v_updated=row_count;
  select count(distinct ci.product_id)::int into v_expected_tracked
  from public.cart_items ci
  join public.carts c on c.id=ci.cart_id
  join public.products p on p.id=ci.product_id
  join public.vendors v on v.id=p.vendor_id
  where c.user_id=v_customer and v.inventory_mode='tracked';
  if v_updated<>v_expected_tracked then raise exception 'Stock changed while placing the order'; end if;

  update public.products p set stock_quantity=p.stock_quantity-local_items.quantity,updated_at=now()
    from (
      select ci.product_id,sum(ci.quantity)::integer as quantity
      from public.cart_items ci join public.carts c on c.id=ci.cart_id
      join public.products item on item.id=ci.product_id
      where c.user_id=v_customer and item.catalog_scope='local'
        and item.vendor_id is null and item.local_store_id is not null
      group by ci.product_id
    ) local_items
    where p.id=local_items.product_id and p.stock_quantity>=local_items.quantity and p.is_available;
  get diagnostics v_updated=row_count;
  if v_updated<>(
    select count(distinct ci.product_id)::integer
    from public.cart_items ci join public.carts c on c.id=ci.cart_id
    join public.products item on item.id=ci.product_id
    where c.user_id=v_customer and item.catalog_scope='local'
      and item.vendor_id is null and item.local_store_id is not null
  ) then raise exception 'Local product stock changed while placing the order'; end if;

  update public.product_variants pv set stock_quantity=pv.stock_quantity-local_options.quantity
    from (
      select ci.variant_id,sum(ci.quantity)::integer as quantity
      from public.cart_items ci join public.carts c on c.id=ci.cart_id
      join public.products item on item.id=ci.product_id
      where c.user_id=v_customer and ci.variant_id is not null and item.catalog_scope='local'
        and item.vendor_id is null and item.local_store_id is not null
      group by ci.variant_id
    ) local_options
    where pv.id=local_options.variant_id and pv.stock_quantity>=local_options.quantity and pv.is_available;
  get diagnostics v_updated=row_count;
  if v_updated<>(
    select count(distinct ci.variant_id)::integer
    from public.cart_items ci join public.carts c on c.id=ci.cart_id
    join public.products item on item.id=ci.product_id
    where c.user_id=v_customer and ci.variant_id is not null and item.catalog_scope='local'
      and item.vendor_id is null and item.local_store_id is not null
  ) then raise exception 'Local option stock changed while placing the order'; end if;

  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;
  return query select v_parent_id,v_order_number,v_total;
end;
$function$

