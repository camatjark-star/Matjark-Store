-- Allow coupons to target all store products, one category, or one product.
alter table public.coupons
  add column if not exists category_id uuid references public.categories(id) on delete restrict,
  add column if not exists product_id uuid references public.products(id) on delete restrict;

alter table public.coupons add constraint coupons_single_scope_check
  check (num_nonnulls(category_id,product_id)<=1) not valid;
create index if not exists coupons_category_scope_idx on public.coupons(category_id) where category_id is not null;
create index if not exists coupons_product_scope_idx on public.coupons(product_id) where product_id is not null;

create or replace function public.validate_coupon_scope()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_product_vendor uuid;
begin
  if new.category_id is not null and not exists(
    select 1 from public.vendor_categories vc
    where vc.vendor_id=new.vendor_id and vc.category_id=new.category_id
  ) then raise exception 'Coupon category must be assigned to its store' using errcode='23514'; end if;
  if new.product_id is not null then
    select p.vendor_id into v_product_vendor from public.products p where p.id=new.product_id;
    if v_product_vendor is distinct from new.vendor_id then raise exception 'Coupon product must belong to its store' using errcode='23514'; end if;
  end if;
  return new;
end;
$$;
drop trigger if exists coupons_validate_scope on public.coupons;
create trigger coupons_validate_scope before insert or update of vendor_id,category_id,product_id on public.coupons
for each row execute function public.validate_coupon_scope();
revoke all on function public.validate_coupon_scope() from public,anon,authenticated;

create or replace function public.create_parent_order_with_options(
  p_address_id uuid,
  p_notes text default null,
  p_payment_method text default 'cash'
)
returns table(parent_order_id uuid,order_number text,total_amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := auth.uid();
  v_parent_id uuid;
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
  v_minimum_order numeric(12,2);
  v_city text;
  v_coupon_codes jsonb := '[]'::jsonb;
  v_capacity int;
begin
  if v_customer is null then raise exception 'Authentication required' using errcode='42501'; end if;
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
  perform p.id from public.products p join public.cart_items ci on ci.product_id=p.id join public.carts c on c.id=ci.cart_id
    where c.user_id=v_customer order by p.id for update of p;
  if exists(select 1 from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    where c.user_id=v_customer and (not p.is_available or p.stock_quantity<ci.quantity or c.vendor_id<>p.vendor_id)) then
    raise exception 'A cart item is unavailable, belongs to another store, or lacks stock';
  end if;

  select round(sum(ci.quantity * case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end),2),
    round(sum(ci.quantity * case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end * p.tax_rate/100),2)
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

  insert into public.parent_orders as po(customer_id,address_id,payment_method,status,subtotal,tax_amount,delivery_fee,total_amount,discount_amount,notes)
    values(v_customer,p_address_id,v_payment,'pending',v_subtotal,v_tax,0,v_subtotal+v_tax,0,nullif(trim(p_notes),''))
    returning po.id,po.order_number into v_parent_id,v_order_number;

  for v_vendor in
    select p.vendor_id,c.vendor_id as cart_vendor_id,c.coupon_id,
      round(sum(ci.quantity*case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end),2) as subtotal,
      round(sum(ci.quantity*case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end*p.tax_rate/100),2) as tax
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    where c.user_id=v_customer group by p.vendor_id,c.vendor_id,c.coupon_id order by p.vendor_id
  loop
    if v_vendor.vendor_id is distinct from v_vendor.cart_vendor_id then raise exception 'Cart store does not match its products'; end if;
    v_discount:=0;
    if v_vendor.coupon_id is not null then
      select * into v_coupon from public.coupons where id=v_vendor.coupon_id for update;
      if not found or not v_coupon.is_active or v_coupon.vendor_id is distinct from v_vendor.vendor_id
        or v_coupon.starts_at>now() or (v_coupon.ends_at is not null and v_coupon.ends_at<=now())
        or (v_coupon.usage_limit is not null and v_coupon.used_count>=v_coupon.usage_limit) then
        raise exception 'Coupon is expired, inactive, exhausted, or not assigned to this store';
      end if;
      select coalesce(round(sum(ci.quantity*case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end),2),0)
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
      end if;
      if coalesce(v_global_free_enabled,false) and v_vendor.subtotal>=v_global_free_minimum then v_vendor_delivery:=0; end if;
      if v_shipping_payer in ('platform','merchant') then v_vendor_delivery:=0; end if;
    else
      v_vendor_delivery:=0;
    end if;
    v_vendor_delivery:=greatest(0,coalesce(v_vendor_delivery,0));
    v_parent_delivery:=v_parent_delivery+v_vendor_delivery;

    insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_zone_id,coupon_id,coupon_code)
      values(v_parent_id,v_customer,v_vendor.vendor_id,p_address_id,'pending',v_payment,'pending',v_vendor.subtotal,v_vendor.tax,v_vendor_delivery,v_discount,v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,nullif(trim(p_notes),''),case when v_zone.id is not null then v_zone.id else null end,case when v_vendor.coupon_id is not null then v_coupon.id else null end,case when v_vendor.coupon_id is not null then v_coupon.code else null end)
      returning id into v_order_id;

    with item_base as (
      select p.id,p.name,ci.quantity,
        case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end as unit_price,
        round(ci.quantity*(case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end)*p.tax_rate/100,2) as item_tax,
        round(ci.quantity*(case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end),2) as base_amount,
        (v_vendor.coupon_id is not null and (v_coupon.category_id is null or p.category_id=v_coupon.category_id) and (v_coupon.product_id is null or p.id=v_coupon.product_id)) as coupon_eligible
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
    ), ranked as (
      select *,row_number() over(order by case when coupon_eligible then 0 else 1 end,id) as eligible_row_num,
        count(*) filter(where coupon_eligible) over() as eligible_count
      from item_base
    ), provisional as (
      select *,case
        when not coupon_eligible then 0
        when eligible_row_num=eligible_count then v_discount-coalesce(sum(case when coupon_eligible then round(v_discount*base_amount/nullif(v_eligible_subtotal,0),2) else 0 end) over(order by eligible_row_num rows between unbounded preceding and 1 preceding),0)
        else round(v_discount*base_amount/nullif(v_eligible_subtotal,0),2)
      end as item_discount
      from ranked
    )
    insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,tax_amount,discount_amount,total_amount)
    select v_order_id,id,name,quantity,unit_price,item_tax,item_discount,round(base_amount+item_tax-item_discount,2) from provisional;

    insert into public.payments(order_id,method,status,amount,currency)
      values(v_order_id,v_payment,'pending',v_vendor.subtotal+v_vendor.tax+v_vendor_delivery-v_discount,'EGP');
  end loop;

  v_total:=v_subtotal+v_tax+v_parent_delivery-v_parent_discount;
  update public.parent_orders set discount_amount=v_parent_discount,delivery_fee=v_parent_delivery,total_amount=v_total,coupon_codes=v_coupon_codes where id=v_parent_id;
  update public.products p set stock_quantity=p.stock_quantity-grouped.quantity
    from (select ci.product_id,sum(ci.quantity)::int as quantity from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer group by ci.product_id) grouped
    where p.id=grouped.product_id and p.stock_quantity>=grouped.quantity and p.is_available;
  get diagnostics v_updated=row_count;
  if v_updated<>(select count(distinct ci.product_id)::int from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer) then raise exception 'Stock changed while placing the order'; end if;
  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;
  return query select v_parent_id,v_order_number,v_total;
end;
$$;

revoke all on function public.create_parent_order_with_options(uuid,text,text) from public,anon;
grant execute on function public.create_parent_order_with_options(uuid,text,text) to authenticated;

create or replace function public.get_admin_coupon_summaries()
returns table(coupon_id uuid,usage_count bigint,discount_total numeric)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  return query
    select u.coupon_id,count(*)::bigint,coalesce(sum(u.discount_amount),0)::numeric
    from public.coupon_usages u group by u.coupon_id;
end;
$$;
revoke all on function public.get_admin_coupon_summaries() from public,anon;
grant execute on function public.get_admin_coupon_summaries() to authenticated;
