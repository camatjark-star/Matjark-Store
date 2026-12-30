-- Allow legacy or stale inactive product_variant rows to behave like a
-- single-price product instead of blocking cart insertion.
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
  active_variant_count integer;
  variant_delta numeric := 0;
  effective_price numeric;
begin
  if new.quantity < 1 or new.quantity > 99 then
    raise exception 'Invalid cart quantity' using errcode = '22023';
  end if;
  select c.vendor_id into cart_vendor_id
  from public.carts c
  where c.id = new.cart_id and c.user_id = auth.uid();
  if not found then
    raise exception 'Cart access required' using errcode = '42501';
  end if;

  select p.vendor_id, p.price, p.discount_price, p.stock_quantity, p.is_available
  into product_vendor_id, product_price, product_discount, product_stock, product_available
  from public.products p
  where p.id = new.product_id
  for share;
  if not found then
    raise exception 'Product not found' using errcode = '23514';
  end if;
  select v.inventory_mode into vendor_mode
  from public.vendors v
  where v.id = product_vendor_id and v.status = 'approved' and v.is_open
  for share;
  if not found then
    raise exception 'Store is unavailable' using errcode = '23514';
  end if;
  if product_vendor_id is distinct from cart_vendor_id then
    raise exception 'Product belongs to a different store' using errcode = '23514';
  end if;
  if not product_available then
    raise exception 'Product is unavailable' using errcode = '23514';
  end if;

  select count(*)::integer
  into active_variant_count
  from public.product_variants pv
  where pv.product_id = new.product_id and pv.is_available;

  if active_variant_count = 0 then
    if new.variant_id is not null then
      raise exception 'Selected price option does not belong to this product' using errcode = '23514';
    end if;
  elsif new.variant_id is null then
    if active_variant_count > 1 then
      raise exception 'A price option must be selected' using errcode = '22023';
    end if;
    select pv.id into new.variant_id
    from public.product_variants pv
    where pv.product_id = new.product_id and pv.is_available
    order by pv.is_default desc, pv.sort_order, pv.id
    limit 1
    for share;
  end if;

  if active_variant_count > 0 then
    select pv.price_delta into variant_delta
    from public.product_variants pv
    where pv.id = new.variant_id
      and pv.product_id = new.product_id
      and pv.is_available
    for share;
    if not found then
      raise exception 'Selected price option is unavailable or does not belong to this product' using errcode = '23514';
    end if;
  end if;

  if vendor_mode = 'tracked' and product_stock < new.quantity then
    raise exception 'Insufficient stock' using errcode = 'P0001';
  end if;
  effective_price := product_price + coalesce(variant_delta,0)
    + case when product_discount is not null and product_discount < product_price then product_discount - product_price else 0 end;
  if effective_price <= 0 then raise exception 'Price must be positive' using errcode = '23514'; end if;
  new.unit_price := effective_price;
  return new;
end;
$$;
