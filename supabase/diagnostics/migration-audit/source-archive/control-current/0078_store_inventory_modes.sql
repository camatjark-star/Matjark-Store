alter table public.categories
  add column if not exists default_inventory_mode text;
update public.categories
set default_inventory_mode = 'made_to_order'
where default_inventory_mode is null
  and (
    slug in (
      'مطاعم-و-حلويات',
      'restaurants',
      'restaurant',
      'cafes',
      'cafe',
      'bakeries',
      'bakery',
      'sweets',
      'juice',
      'juices',
      'prepared-food'
    )
    or coalesce(name->>'ar','') ~ '(مطاعم|كافيه|مخبز|حلويات|عصائر|مأكولات جاهزة|وجبات جاهزة)'
    or lower(coalesce(name->>'en','')) ~ '(restaurant|cafe|bakery|bakeries|sweets|juice|prepared food|ready meals|ready food|takeaway)'
  );
update public.categories set default_inventory_mode = 'tracked' where default_inventory_mode is null;
alter table public.categories
  alter column default_inventory_mode set default 'tracked',
  alter column default_inventory_mode set not null;
alter table public.categories
  drop constraint if exists categories_default_inventory_mode_check;
alter table public.categories
  add constraint categories_default_inventory_mode_check
  check (default_inventory_mode in ('tracked', 'made_to_order', 'untracked'));

alter table public.categories
  alter column default_inventory_mode drop default;

create or replace function public.initialize_category_inventory_mode()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.default_inventory_mode is null then
    new.default_inventory_mode := case
      when new.slug in ('restaurants', 'restaurant', 'cafes', 'cafe', 'bakeries', 'bakery', 'sweets', 'juice', 'juices', 'prepared-food')
        or coalesce(new.name->>'ar', '') ~ '(مطاعم|كافيه|مخبز|حلويات|عصائر|مأكولات جاهزة|وجبات جاهزة)'
        or lower(coalesce(new.name->>'en', '')) ~ '(restaurant|cafe|bakery|bakeries|sweets|juice|prepared food|ready meals|ready food|takeaway)'
      then 'made_to_order'
      else 'tracked'
    end;
  end if;
  return new;
end;
$$;
revoke all on function public.initialize_category_inventory_mode() from public, anon, authenticated;
drop trigger if exists categories_initialize_inventory_mode on public.categories;
create trigger categories_initialize_inventory_mode
before insert or update of slug, name, default_inventory_mode on public.categories
for each row execute function public.initialize_category_inventory_mode();

alter table public.vendors
  add column if not exists inventory_mode text;
update public.vendors v
set inventory_mode = coalesce(c.default_inventory_mode, 'tracked')
from public.categories c
where c.id = v.category_id and v.inventory_mode is null;
update public.vendors set inventory_mode = 'tracked' where inventory_mode is null;
alter table public.vendors
  alter column inventory_mode set default 'tracked',
  alter column inventory_mode set not null;
alter table public.vendors
  drop constraint if exists vendors_inventory_mode_check;
alter table public.vendors
  add constraint vendors_inventory_mode_check
  check (inventory_mode in ('tracked', 'made_to_order', 'untracked'));

alter table public.products
  add column if not exists in_stock boolean generated always as (stock_quantity > 0) stored;
alter table public.order_items
  add column if not exists inventory_tracked boolean not null default true;
alter table public.orders
  add column if not exists inventory_restocked_at timestamptz;

update public.orders
set inventory_restocked_at = coalesce(updated_at, created_at, now())
where status = 'cancelled' and inventory_restocked_at is null;
update public.products
set specifications = specifications - 'stock_quantity_missing'
where specifications ? 'stock_quantity_missing';

grant select (inventory_mode) on public.vendors to anon, authenticated;

create or replace function public.initialize_vendor_inventory_mode()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  category_mode text;
begin
  if new.inventory_mode = 'tracked' and new.category_id is not null then
    select c.default_inventory_mode into category_mode
    from public.categories c
    where c.id = new.category_id and c.is_active;
    if category_mode is not null then
      new.inventory_mode := category_mode;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists vendors_initialize_inventory_mode on public.vendors;
create trigger vendors_initialize_inventory_mode
before insert on public.vendors
for each row execute function public.initialize_vendor_inventory_mode();

create or replace function public.preserve_optional_import_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  store_mode text;
  quantity_missing boolean;
begin
  select v.inventory_mode into store_mode
  from public.vendors v
  where v.id = new.vendor_id;
  if not found then
    raise exception 'Store not found' using errcode = '23503';
  end if;

  quantity_missing := coalesce(new.specifications->>'stock_quantity_missing', 'false') = 'true';
  if quantity_missing and store_mode = 'tracked' then
    raise exception 'Stock quantity is required for this store' using errcode = '22023';
  end if;
  if quantity_missing and tg_op = 'UPDATE' and store_mode <> 'tracked' then
    new.stock_quantity := old.stock_quantity;
  end if;
  if quantity_missing then
    new.specifications := coalesce(new.specifications, '{}'::jsonb) - 'stock_quantity_missing';
  end if;
  return new;
end;
$$;

revoke all on function public.preserve_optional_import_stock() from public, anon, authenticated;
drop trigger if exists products_optional_import_stock on public.products;
create trigger products_optional_import_stock
before insert or update of vendor_id, stock_quantity, specifications on public.products
for each row execute function public.preserve_optional_import_stock();

create or replace function public.set_store_inventory_mode(p_vendor_id uuid, p_inventory_mode text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_inventory_mode is null or p_inventory_mode not in ('tracked', 'made_to_order', 'untracked') then
    raise exception 'Invalid inventory mode' using errcode = '22023';
  end if;
  if not (
    public.is_admin()
    or public.has_staff_permission('stores.manage')
    or public.owns_vendor(p_vendor_id)
  ) then
    raise exception 'Store access required' using errcode = '42501';
  end if;

  update public.vendors
  set inventory_mode = p_inventory_mode
  where id = p_vendor_id;
  if not found then
    raise exception 'Store not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.set_store_inventory_mode(uuid, text) from public, anon;
grant execute on function public.set_store_inventory_mode(uuid, text) to authenticated;

create or replace function public.validate_cart_item_inventory()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  cart_vendor_id uuid;
  product_vendor_id uuid;
  product_price numeric;
  product_discount numeric;
  product_stock integer;
  product_available boolean;
  vendor_mode text;
begin
  select c.vendor_id into cart_vendor_id
  from public.carts c
  where c.id = new.cart_id and c.user_id = auth.uid();
  if not found then
    raise exception 'Cart access required' using errcode = '42501';
  end if;

  select p.vendor_id into product_vendor_id
  from public.products p
  where p.id = new.product_id;
  if not found then
    raise exception 'Product not found' using errcode = '23514';
  end if;
  select v.inventory_mode into vendor_mode
  from public.vendors v
  where v.id = product_vendor_id
    and v.status = 'approved'
    and v.is_open
  for share;
  if not found then
    raise exception 'Store is unavailable' using errcode = '23514';
  end if;
  select p.price, p.discount_price, p.stock_quantity, p.is_available
  into product_price, product_discount, product_stock, product_available
  from public.products p
  where p.id = new.product_id and p.vendor_id = product_vendor_id
  for share;
  if not found then
    raise exception 'Product changed stores' using errcode = '23514';
  end if;
  if product_vendor_id is distinct from cart_vendor_id then
    raise exception 'Product belongs to a different store' using errcode = '23514';
  end if;
  if not product_available then
    raise exception 'Product is unavailable' using errcode = '23514';
  end if;
  if vendor_mode = 'tracked' and product_stock < new.quantity then
    raise exception 'Insufficient stock' using errcode = 'P0001';
  end if;

  new.unit_price := case
    when product_discount is not null and product_discount < product_price then product_discount
    else product_price
  end;
  return new;
end;
$$;

revoke all on function public.validate_cart_item_inventory() from public, anon, authenticated;
drop trigger if exists cart_items_inventory_guard on public.cart_items;
create trigger cart_items_inventory_guard
before insert or update of cart_id, product_id, quantity on public.cart_items
for each row execute function public.validate_cart_item_inventory();

create or replace function public.create_parent_order_with_options(
  p_address_id uuid,
  p_notes text default null,
  p_payment_method text default 'cash'
)
returns table(parent_order_id uuid, order_number text, total_amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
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
    select p.vendor_id,c.vendor_id as cart_vendor_id,c.coupon_id,v.inventory_mode,
      round(sum(ci.quantity*case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end),2) as subtotal,
      round(sum(ci.quantity*case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end*p.tax_rate/100),2) as tax
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    join public.vendors v on v.id=p.vendor_id
    where c.user_id=v_customer group by p.vendor_id,c.vendor_id,c.coupon_id,v.inventory_mode order by p.vendor_id
  loop
    if v_vendor.vendor_id is distinct from v_vendor.cart_vendor_id then raise exception 'Cart store does not match its products'; end if;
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
        ci.quantity*(case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end)*p.tax_rate/100 as raw_item_tax,
        round(ci.quantity*(case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end),2) as base_amount,
        (v_vendor.coupon_id is not null and (v_coupon.category_id is null or p.category_id=v_coupon.category_id) and (v_coupon.product_id is null or p.id=v_coupon.product_id)) as coupon_eligible,
        (v.inventory_mode='tracked') as inventory_tracked
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      join public.vendors v on v.id=p.vendor_id
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
    ), ranked as (
      select *,row_number() over(order by case when coupon_eligible then 0 else 1 end,id) as eligible_row_num,
        count(*) filter(where coupon_eligible) over() as eligible_count,
        row_number() over(order by id) as tax_row_num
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
    insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,tax_amount,discount_amount,total_amount,inventory_tracked)
    select v_order_id,id,name,quantity,unit_price,allocated_tax,item_discount,round(base_amount+allocated_tax-item_discount,2),inventory_tracked from provisional;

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
  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;
  return query select v_parent_id,v_order_number,v_total;
end;
$$;

revoke all on function public.create_parent_order_with_options(uuid, text, text) from public, anon;
grant execute on function public.create_parent_order_with_options(uuid, text, text) to authenticated;

create or replace function public.restore_cancelled_order_inventory()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'cancelled'
    and old.status is distinct from new.status
    and new.inventory_restocked_at is null then
    perform p.id
    from public.products p
    join (
      select oi.product_id
      from public.order_items oi
      where oi.order_id = new.id
        and oi.product_id is not null
        and oi.inventory_tracked
      group by oi.product_id
      order by oi.product_id
    ) ordered_products on ordered_products.product_id = p.id
    for update of p;

    perform set_config('matjark.inventory_reason', 'Restock after cancelling order ' || new.order_number, true);

    update public.products p
    set stock_quantity = p.stock_quantity + cancelled_items.quantity
    from (
      select oi.product_id, sum(oi.quantity)::bigint as quantity
      from public.order_items oi
      where oi.order_id = new.id
        and oi.product_id is not null
        and oi.inventory_tracked
      group by oi.product_id
    ) cancelled_items
    where p.id = cancelled_items.product_id;
    new.inventory_restocked_at := now();
  end if;
  return new;
end;
$$;

revoke all on function public.restore_cancelled_order_inventory() from public, anon, authenticated;
drop trigger if exists trg_restock_cancelled_order on public.orders;
create trigger trg_restock_cancelled_order
before update of status on public.orders
for each row execute function public.restore_cancelled_order_inventory();

create or replace function public.get_merchant_dashboard_summary(p_vendor_id uuid,p_from timestamptz,p_to timestamptz)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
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
    'products_low_stock',(select count(*) from public.products p where p.vendor_id=p_vendor_id and p.stock_quantity<=5 and exists (select 1 from public.vendors v where v.id=p.vendor_id and v.inventory_mode='tracked')),
    'products_unavailable',(select count(*) from public.products p join public.vendors v on v.id=p.vendor_id where p.vendor_id=p_vendor_id and (not p.is_available or (v.inventory_mode='tracked' and p.stock_quantity<=0))),
    'customers_total',(select count(distinct o.customer_id) from public.orders o where o.vendor_id=p_vendor_id)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_dashboard_summary(uuid,timestamptz,timestamptz) to authenticated;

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
    'products_unavailable', (select count(*) from public.products p join public.vendors v on v.id=p.vendor_id where not p.is_available or (v.inventory_mode='tracked' and p.stock_quantity<=0)),
    'payments_pending', (select count(*) from public.payments p where p.status='pending' and p.created_at>=p_from and p.created_at<p_to),
    'payments_collected', coalesce((select sum(p.amount) from public.payments p join public.orders o on o.id=p.order_id where p.status='paid' and o.status not in ('cancelled','refunded') and p.created_at>=p_from and p.created_at<p_to),0),
    'payments_pending_amount', coalesce((select sum(p.amount) from public.payments p where p.status='pending' and p.created_at>=p_from and p.created_at<p_to),0)
  ) into result;
  return result;
end;
$$;
revoke all on function public.get_admin_dashboard_summary(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_dashboard_summary(timestamptz,timestamptz) to authenticated;

create or replace function public.get_authorized_product_inventory(
  p_vendor_id uuid default null,
  p_product_ids uuid[] default null,
  p_stock_filter text default null
)
returns table(product_id uuid, vendor_id uuid, stock_quantity integer, inventory_mode text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if p_stock_filter is not null and p_stock_filter not in ('out', 'low', 'in') then
    raise exception 'Invalid stock filter' using errcode = '22023';
  end if;
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_vendor_id is not null then
    if not (
      public.owns_vendor(p_vendor_id)
      or public.is_admin()
      or public.has_staff_permission('inventory.manage')
      or public.has_staff_permission('catalog.manage')
      or public.has_staff_permission('stores.manage')
    ) then
      raise exception 'Store inventory access required' using errcode = '42501';
    end if;
  elsif not (
    public.is_admin()
    or public.has_staff_permission('inventory.manage')
    or public.has_staff_permission('catalog.manage')
  ) then
    raise exception 'Inventory access required' using errcode = '42501';
  end if;

  return query
  select p.id, p.vendor_id, p.stock_quantity, v.inventory_mode
  from public.products p
  join public.vendors v on v.id = p.vendor_id
  where (p_vendor_id is null or p.vendor_id = p_vendor_id)
    and (p_product_ids is null or p.id = any(p_product_ids))
    and (
      p_stock_filter is null
      or (p_stock_filter = 'out' and p.stock_quantity = 0)
      or (p_stock_filter = 'low' and p.stock_quantity between 1 and 5)
      or (p_stock_filter = 'in' and p.stock_quantity > 0)
    );
end;
$$;

revoke all on function public.get_authorized_product_inventory(uuid, uuid[], text) from public, anon, service_role;
grant execute on function public.get_authorized_product_inventory(uuid, uuid[], text) to authenticated;

revoke select on public.products from public, anon, authenticated;
revoke select (stock_quantity) on public.products from public, anon, authenticated;
grant select (
  id, vendor_id, category_id, vendor_product_category_id, name, description, images,
  sku, barcode, price, discount_price, tax_rate, preparation_minutes, in_stock,
  is_available, created_at, updated_at, slug, is_featured, specifications, currency
) on public.products to anon, authenticated;
