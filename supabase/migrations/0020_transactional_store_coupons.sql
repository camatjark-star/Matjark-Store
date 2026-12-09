-- Store-scoped coupons are validated and redeemed inside the atomic checkout transaction.
alter table public.coupons add column if not exists per_customer_limit integer;
alter table public.parent_orders add column if not exists discount_amount numeric(12,2) not null default 0;
create table if not exists public.coupon_usages (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references public.coupons(id) on delete restrict,
  user_id uuid not null references public.profiles(id) on delete restrict,
  parent_order_id uuid not null references public.parent_orders(id) on delete restrict,
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  discount_amount numeric(12,2) not null check (discount_amount >= 0),
  created_at timestamptz not null default now(),
  unique (coupon_id, parent_order_id)
);
create index if not exists coupon_usages_customer_idx on public.coupon_usages(coupon_id,user_id,created_at desc);
alter table public.coupon_usages enable row level security;
drop policy if exists coupon_usages_related_read on public.coupon_usages;
create policy coupon_usages_related_read on public.coupon_usages for select to authenticated using (
  public.is_admin() or user_id=auth.uid() or public.owns_vendor(vendor_id)
);
grant select on public.coupon_usages to authenticated;
revoke insert,update,delete,truncate,references,trigger on public.coupon_usages from anon,authenticated;

create or replace function public.create_parent_order(p_address_id uuid,p_notes text default null)
returns table(parent_order_id uuid,order_number text,total_amount numeric)
language plpgsql security definer set search_path='' as $$
declare
  v_customer uuid := auth.uid();
  v_parent_id uuid;
  v_order_number text;
  v_subtotal numeric(12,2);
  v_tax numeric(12,2);
  v_total numeric(12,2);
  v_vendor record;
  v_coupon public.coupons%rowtype;
  v_order_id uuid;
  v_expected int;
  v_updated int;
  v_discount numeric(12,2);
  v_parent_discount numeric(12,2) := 0;
begin
  if v_customer is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if not exists(select 1 from public.addresses a where a.id=p_address_id and a.user_id=v_customer) then
    raise exception 'A valid delivery address is required';
  end if;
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
  insert into public.parent_orders as po(customer_id,address_id,payment_method,status,subtotal,tax_amount,total_amount,discount_amount,notes)
    values(v_customer,p_address_id,'cash','pending',v_subtotal,v_tax,v_subtotal+v_tax,0,nullif(trim(p_notes),''))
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
      if v_vendor.subtotal<coalesce(v_coupon.min_order_amount,0) then raise exception 'Order does not meet the coupon minimum'; end if;
      if v_coupon.per_customer_limit is not null and (select count(*) from public.coupon_usages u where u.coupon_id=v_coupon.id and u.user_id=v_customer)>=v_coupon.per_customer_limit then
        raise exception 'Coupon customer usage limit reached';
      end if;
      v_discount:=case when v_coupon.discount_type='percentage' then round(v_vendor.subtotal*v_coupon.discount_value/100,2) else least(v_vendor.subtotal,v_coupon.discount_value) end;
      if v_coupon.max_discount_amount is not null then v_discount:=least(v_discount,v_coupon.max_discount_amount); end if;
      v_discount:=least(v_vendor.subtotal,greatest(0,v_discount));
      update public.coupons set used_count=used_count+1 where id=v_coupon.id;
      insert into public.coupon_usages(coupon_id,user_id,parent_order_id,vendor_id,discount_amount)
        values(v_coupon.id,v_customer,v_parent_id,v_vendor.vendor_id,v_discount);
      v_parent_discount:=v_parent_discount+v_discount;
    end if;

    insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,discount_amount,total_amount,notes)
      values(v_parent_id,v_customer,v_vendor.vendor_id,p_address_id,'pending','cash','pending',v_vendor.subtotal,v_vendor.tax,v_discount,v_vendor.subtotal+v_vendor.tax-v_discount,nullif(trim(p_notes),''))
      returning id into v_order_id;
    insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,tax_amount,discount_amount,total_amount)
      select v_order_id,p.id,p.name,ci.quantity,
        case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end,
        round(ci.quantity*(case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end)*p.tax_rate/100,2),0,
        round(ci.quantity*(case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end)*(1+p.tax_rate/100),2)
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id;
  end loop;

  update public.parent_orders set discount_amount=v_parent_discount,total_amount=v_subtotal+v_tax-v_parent_discount where id=v_parent_id;
  update public.products p set stock_quantity=p.stock_quantity-grouped.quantity
    from (select ci.product_id,sum(ci.quantity)::int as quantity from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer group by ci.product_id) grouped
    where p.id=grouped.product_id and p.stock_quantity>=grouped.quantity and p.is_available;
  get diagnostics v_updated=row_count;
  if v_updated<>(select count(distinct ci.product_id)::int from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer) then raise exception 'Stock changed while placing the order'; end if;
  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;
  return query select v_parent_id,v_order_number,v_subtotal+v_tax-v_parent_discount;
end;
$$;
revoke all on function public.create_parent_order(uuid,text) from public,anon;
grant execute on function public.create_parent_order(uuid,text) to authenticated;
