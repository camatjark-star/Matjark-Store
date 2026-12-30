create or replace function public.create_parent_order(
  p_address_id uuid,
  p_notes text default null
)
returns table (parent_order_id uuid, order_number text, total_amount numeric)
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
  v_order_id uuid;
  v_expected int;
  v_updated int;
begin
  if v_customer is null then raise exception 'Authentication required'; end if;
  if not exists (select 1 from public.addresses a where a.id = p_address_id and a.user_id = v_customer) then
    raise exception 'A valid delivery address is required';
  end if;
  select count(*)::int into v_expected
  from public.cart_items ci join public.carts c on c.id = ci.cart_id
  where c.user_id = v_customer;
  if v_expected = 0 then raise exception 'Your cart is empty'; end if;

  perform c.id from public.carts c where c.user_id=v_customer for update;
  perform ci.id from public.cart_items ci join public.carts c on c.id=ci.cart_id
    where c.user_id=v_customer order by ci.id for update of ci;
  perform p.id
  from public.products p
  join public.cart_items ci on ci.product_id = p.id
  join public.carts c on c.id = ci.cart_id
  where c.user_id = v_customer
  order by p.id
  for update of p;

  if exists (
    select 1 from public.cart_items ci
    join public.carts c on c.id = ci.cart_id
    join public.products p on p.id = ci.product_id
    where c.user_id = v_customer and (not p.is_available or p.stock_quantity < ci.quantity)
  ) then raise exception 'A cart item is unavailable or no longer has enough stock'; end if;

  select round(sum(ci.quantity * case when p.discount_price is not null and p.discount_price < p.price then p.discount_price else p.price end),2),
         round(sum(ci.quantity * case when p.discount_price is not null and p.discount_price < p.price then p.discount_price else p.price end * p.tax_rate / 100),2)
    into v_subtotal, v_tax
  from public.cart_items ci
  join public.carts c on c.id = ci.cart_id
  join public.products p on p.id = ci.product_id
  where c.user_id = v_customer;
  v_subtotal := coalesce(v_subtotal, 0);
  v_tax := coalesce(v_tax, 0);
  v_total := v_subtotal + v_tax;

  insert into public.parent_orders as po(customer_id,address_id,payment_method,status,subtotal,tax_amount,total_amount,notes)
  values(v_customer,p_address_id,'cash','pending',v_subtotal,v_tax,v_total,nullif(trim(p_notes),''))
  returning po.id, po.order_number into v_parent_id, v_order_number;

  for v_vendor in
    select p.vendor_id,
      round(sum(ci.quantity * case when p.discount_price is not null and p.discount_price < p.price then p.discount_price else p.price end),2) as subtotal,
      round(sum(ci.quantity * case when p.discount_price is not null and p.discount_price < p.price then p.discount_price else p.price end * p.tax_rate / 100),2) as tax
    from public.cart_items ci
    join public.carts c on c.id = ci.cart_id
    join public.products p on p.id = ci.product_id
    where c.user_id = v_customer
    group by p.vendor_id
    order by p.vendor_id
  loop
    insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,total_amount,notes)
    values(v_parent_id,v_customer,v_vendor.vendor_id,p_address_id,'pending','cash','pending',v_vendor.subtotal,v_vendor.tax,v_vendor.subtotal+v_vendor.tax,nullif(trim(p_notes),''))
    returning id into v_order_id;

    insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,tax_amount,total_amount)
    select v_order_id,p.id,p.name,ci.quantity,
      case when p.discount_price is not null and p.discount_price < p.price then p.discount_price else p.price end,
      round(ci.quantity * (case when p.discount_price is not null and p.discount_price < p.price then p.discount_price else p.price end) * p.tax_rate / 100,2),
      round(ci.quantity * (case when p.discount_price is not null and p.discount_price < p.price then p.discount_price else p.price end) * (1 + p.tax_rate / 100),2)
    from public.cart_items ci
    join public.carts c on c.id = ci.cart_id
    join public.products p on p.id = ci.product_id
    where c.user_id = v_customer and p.vendor_id = v_vendor.vendor_id;
  end loop;

  update public.products p
  set stock_quantity = p.stock_quantity - grouped.quantity
  from (
    select ci.product_id, sum(ci.quantity)::int as quantity
    from public.cart_items ci join public.carts c on c.id = ci.cart_id
    where c.user_id = v_customer group by ci.product_id
  ) grouped
  where p.id = grouped.product_id and p.stock_quantity >= grouped.quantity and p.is_available;
  get diagnostics v_updated = row_count;
  if v_updated <> (select count(distinct ci.product_id)::int from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer) then
    raise exception 'Stock changed while placing the order';
  end if;

  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;
  return query select v_parent_id,v_order_number,v_total;
end;
$$;
revoke all on function public.create_parent_order(uuid,text) from public, anon;
grant execute on function public.create_parent_order(uuid,text) to authenticated;
