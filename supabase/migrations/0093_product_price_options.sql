alter table public.product_variants
  add column if not exists is_default boolean not null default false,
  add column if not exists sort_order integer not null default 0;

alter table public.order_items
  add column if not exists variant_name text;

do $$
declare
  product_row record;
  option_row jsonb;
  option_index integer;
  option_name text;
  option_price text;
  option_default boolean;
  option_available boolean;
begin
  for product_row in
    select p.id, p.price, p.specifications->'price_options' as options
    from public.products p
    where p.admin_deleted_at is null
      and jsonb_typeof(p.specifications->'price_options') = 'array'
      and jsonb_array_length(p.specifications->'price_options') > 1
      and not exists (select 1 from public.product_variants pv where pv.product_id = p.id)
  loop
    option_index := 0;
    for option_row in select value from jsonb_array_elements(product_row.options)
    loop
      option_index := option_index + 1;
      if jsonb_typeof(option_row) = 'object' then
        option_price := coalesce(option_row->>'price', '');
        option_default := coalesce((option_row->>'is_default')::boolean, false);
        option_available := coalesce((option_row->>'is_available')::boolean, true);
        option_name := case
          when jsonb_typeof(option_row->'name') = 'object' then coalesce(option_row->'name'->>'ar', option_row->'name'->>'en', '')
          else coalesce(option_row->>'name', '')
        end;
      else
        option_price := option_row #>> '{}';
        option_name := '';
        option_default := option_index = 1;
        option_available := true;
      end if;
      if option_name = '' then option_name := 'خيار مؤقت ' || option_index || ' (راجع الاسم)'; end if;
      if option_price ~ '^[0-9]{1,10}([.][0-9]{1,2})?$' and option_price::numeric > 0 then
        insert into public.product_variants(product_id,name,price_delta,is_available,is_default,sort_order)
        values(
          product_row.id,
          jsonb_build_object('ar',option_name,'en',option_name),
          option_price::numeric - product_row.price,
          option_available,
          option_default and option_available,
          option_index - 1
        );
      end if;
    end loop;
  end loop;

  update public.product_variants pv
  set is_default = ranked.is_default,
      sort_order = ranked.sort_order
  from (
    select pv.id,
      row_number() over(partition by pv.product_id order by pv.is_available desc, pv.is_default desc, pv.sort_order, pv.id) - 1 as sort_order,
      row_number() over(partition by pv.product_id order by pv.is_available desc, pv.is_default desc, pv.sort_order, pv.id) = 1 and pv.is_available as is_default
    from public.product_variants pv
    join public.products p on p.id = pv.product_id
    where p.admin_deleted_at is null
  ) ranked
  where pv.id = ranked.id;

  update public.products p
  set specifications = p.specifications - 'price_options'
  where p.admin_deleted_at is null
    and jsonb_typeof(p.specifications) = 'object'
    and p.specifications ? 'price_options';
end;
$$;

alter table public.product_variants
  add constraint product_variants_nonnegative_sort_order check (sort_order >= 0);

create unique index if not exists product_variants_one_active_default
  on public.product_variants(product_id)
  where is_available and is_default;

create or replace function public.sync_product_price_options(p_product_id uuid, p_options jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  product_price numeric(12,2);
  product_discount numeric(12,2);
  option_row record;
  option_id uuid;
  option_name text;
  option_price_text text;
  option_price numeric(12,2);
  option_available boolean;
  option_default boolean;
  active_count integer := 0;
  default_count integer := 0;
  keep_ids uuid[] := array[]::uuid[];
  options_count integer;
begin
  select p.price, p.discount_price into product_price, product_discount
  from public.products p
  where p.id = p_product_id
  for update;
  if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
  if p_options is null or jsonb_typeof(p_options) <> 'array' or jsonb_array_length(p_options) > 50 then
    raise exception 'Invalid product price options' using errcode = '22023';
  end if;

  options_count := jsonb_array_length(p_options);
  update public.product_variants
  set is_available = false, is_default = false
  where product_id = p_product_id;

  if options_count = 1 and jsonb_typeof(p_options->0) <> 'object' then
    return;
  end if;

  for option_row in
    select value, ordinality
    from jsonb_array_elements(p_options) with ordinality
  loop
    option_id := null;
    option_price_text := '';
    option_name := '';
    option_available := true;
    option_default := option_row.ordinality = 1;

    if jsonb_typeof(option_row.value) = 'object' then
      option_price_text := coalesce(option_row.value->>'price', '');
      option_name := case
        when jsonb_typeof(option_row.value->'name') = 'object' then coalesce(option_row.value->'name'->>'ar', option_row.value->'name'->>'en', '')
        else coalesce(option_row.value->>'name', '')
      end;
      option_available := coalesce((option_row.value->>'is_available')::boolean, true);
      option_default := coalesce((option_row.value->>'is_default')::boolean, false);
      if nullif(option_row.value->>'id', '') is not null then
        if (option_row.value->>'id') !~ '^[0-9a-fA-F-]{36}$' then
          raise exception 'Invalid product price option id' using errcode = '22023';
        end if;
        option_id := (option_row.value->>'id')::uuid;
        if option_id = any(keep_ids) then
          raise exception 'Price option ids must be unique' using errcode = '22023';
        end if;
      end if;
    else
      option_price_text := option_row.value #>> '{}';
      option_name := 'خيار مؤقت ' || option_row.ordinality || ' (راجع الاسم)';
    end if;

    if option_name = '' or length(option_name) > 120
      or option_price_text !~ '^[0-9]{1,10}([.][0-9]{1,2})?$' then
      raise exception 'Invalid product price option name or price' using errcode = '22023';
    end if;
    option_price := option_price_text::numeric;
    if option_price <= 0 then raise exception 'Product price options must be positive' using errcode = '22023'; end if;
    if option_available then
      active_count := active_count + 1;
      if option_default then default_count := default_count + 1; end if;
      if product_discount is not null and product_discount < product_price
        and option_price + product_discount - product_price <= 0 then
        raise exception 'Discounted price option must remain positive' using errcode = '22023';
      end if;
    elsif option_default then
      raise exception 'Unavailable price options cannot be the default' using errcode = '22023';
    end if;

    if option_id is not null then
      if not exists (
        select 1 from public.product_variants pv
        where pv.id = option_id and pv.product_id = p_product_id
      ) then
        raise exception 'Price option does not belong to this product' using errcode = '42501';
      end if;
      update public.product_variants
      set name = jsonb_build_object('ar',option_name,'en',option_name),
          price_delta = option_price - product_price,
          is_available = option_available,
          is_default = option_default,
          sort_order = option_row.ordinality - 1
      where id = option_id and product_id = p_product_id;
    else
      insert into public.product_variants(product_id,name,price_delta,is_available,is_default,sort_order)
      values(
        p_product_id,
        jsonb_build_object('ar',option_name,'en',option_name),
        option_price - product_price,
        option_available,
        option_default,
        option_row.ordinality - 1
      )
      returning id into option_id;
    end if;
    keep_ids := array_append(keep_ids, option_id);
  end loop;

  if active_count > 0 and default_count = 0 then
    update public.product_variants
    set is_default = true
    where id = (
      select pv.id from public.product_variants pv
      where pv.product_id = p_product_id and pv.is_available
      order by pv.sort_order, pv.id limit 1
    );
    default_count := 1;
  end if;
  if active_count > 0 and default_count <> 1 then
    raise exception 'Exactly one available price option must be the default' using errcode = '22023';
  end if;

  update public.product_variants
  set is_available = false, is_default = false
  where product_id = p_product_id and not (id = any(keep_ids));
end;
$$;

revoke all on function public.sync_product_price_options(uuid,jsonb) from public, anon, authenticated;

create or replace function public.save_product_with_price_options(
  p_product_id uuid,
  p_vendor_id uuid,
  p_category_id uuid,
  p_vendor_product_category_id uuid,
  p_name jsonb,
  p_description jsonb,
  p_sku text,
  p_barcode text,
  p_price numeric,
  p_discount_price numeric,
  p_stock_quantity integer,
  p_update_stock boolean,
  p_images jsonb,
  p_specifications jsonb,
  p_is_available boolean,
  p_is_featured boolean,
  p_slug text,
  p_price_options jsonb
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := auth.uid();
  can_manage_catalog boolean := public.has_staff_permission('catalog.manage');
  current_vendor_id uuid;
  saved_id uuid;
  featured_value boolean;
begin
  if caller is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if not can_manage_catalog and not exists (
    select 1 from public.vendors v where v.id = p_vendor_id and v.owner_id = caller and v.status = 'approved'
  ) then raise exception 'Store access required' using errcode = '42501'; end if;
  if not exists (
    select 1 from public.vendors v
    join public.vendor_categories vc on vc.vendor_id = v.id
    join public.categories c on c.id = vc.category_id
    where v.id = p_vendor_id and v.status = 'approved' and c.id = p_category_id and c.is_active
  ) then raise exception 'Invalid store category relationship' using errcode = '42501'; end if;
  if p_vendor_product_category_id is not null and not exists (
    select 1 from public.vendor_product_categories c
    where c.id = p_vendor_product_category_id and c.vendor_id = p_vendor_id and c.is_active
  ) then raise exception 'Invalid store category' using errcode = '42501'; end if;
  if p_name is null or jsonb_typeof(p_name) <> 'object'
    or length(coalesce(p_name->>'ar','')) not between 1 and 160
    or p_description is null or jsonb_typeof(p_description) <> 'object'
    or length(coalesce(p_description->>'ar','')) > 4000
    or p_price is null or p_price <= 0
    or (p_discount_price is not null and (p_discount_price < 0 or p_discount_price >= p_price))
    or p_images is null or jsonb_typeof(p_images) <> 'array' or jsonb_array_length(p_images) > 5
    or p_specifications is null or jsonb_typeof(p_specifications) <> 'object'
    or p_is_available is null
    or (p_sku is not null and length(p_sku) > 80)
    or (p_barcode is not null and p_barcode !~ '^[A-Za-z0-9._-]{3,80}$')
    or (p_update_stock and (p_stock_quantity is null or p_stock_quantity < 0))
    or (not p_update_stock and p_stock_quantity is not null) then
    raise exception 'Invalid product data' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_images) as images(value)
    where jsonb_typeof(value) <> 'string'
  ) then raise exception 'Invalid product images' using errcode = '22023'; end if;

  if p_product_id is not null then
    select p.vendor_id into current_vendor_id
    from public.products p where p.id = p_product_id for update;
    if not found then raise exception 'Product not found' using errcode = 'P0002'; end if;
    if not can_manage_catalog and current_vendor_id <> p_vendor_id then
      raise exception 'Product belongs to another store' using errcode = '42501';
    end if;
    featured_value := p_is_featured;
    if not can_manage_catalog then featured_value := null; end if;
    update public.products
    set vendor_id = p_vendor_id,
        category_id = p_category_id,
        vendor_product_category_id = p_vendor_product_category_id,
        name = p_name,
        description = p_description,
        sku = nullif(p_sku,''),
        barcode = nullif(p_barcode,''),
        price = p_price,
        discount_price = p_discount_price,
        stock_quantity = case when p_update_stock then p_stock_quantity else stock_quantity end,
        images = p_images,
        specifications = p_specifications - 'price_options',
        is_available = p_is_available,
        is_featured = coalesce(featured_value,is_featured),
        updated_at = now()
    where id = p_product_id
    returning id into saved_id;
  else
    if nullif(p_slug,'') is null then raise exception 'Product slug is required' using errcode = '22023'; end if;
    insert into public.products(
      vendor_id,category_id,vendor_product_category_id,name,description,sku,barcode,price,discount_price,
      stock_quantity,images,specifications,is_available,is_featured,slug
    ) values (
      p_vendor_id,p_category_id,p_vendor_product_category_id,p_name,p_description,nullif(p_sku,''),nullif(p_barcode,''),
      p_price,p_discount_price,case when p_update_stock then p_stock_quantity else 0 end,p_images,
      p_specifications - 'price_options',p_is_available,coalesce(p_is_featured,false),p_slug
    ) returning id into saved_id;
  end if;

  perform public.sync_product_price_options(saved_id,p_price_options);
  return saved_id;
end;
$$;

revoke all on function public.save_product_with_price_options(uuid,uuid,uuid,uuid,jsonb,jsonb,text,text,numeric,numeric,integer,boolean,jsonb,jsonb,boolean,boolean,text,jsonb) from public, anon;
grant execute on function public.save_product_with_price_options(uuid,uuid,uuid,uuid,jsonb,jsonb,text,text,numeric,numeric,integer,boolean,jsonb,jsonb,boolean,boolean,text,jsonb) to authenticated;

create or replace function public.sync_legacy_product_price_options()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.sync_product_price_options(new.id,new.specifications->'price_options');
  update public.products
  set specifications = new.specifications - 'price_options'
  where id = new.id and specifications ? 'price_options';
  return new;
end;
$$;

revoke all on function public.sync_legacy_product_price_options() from public, anon, authenticated;
drop trigger if exists products_sync_legacy_price_options_insert on public.products;
create trigger products_sync_legacy_price_options_insert
after insert on public.products
for each row when (new.specifications ? 'price_options')
execute function public.sync_legacy_product_price_options();
drop trigger if exists products_sync_legacy_price_options_update on public.products;
create trigger products_sync_legacy_price_options_update
after update of specifications on public.products
for each row when (new.specifications ? 'price_options')
execute function public.sync_legacy_product_price_options();

drop policy if exists product_variants_published_select on public.product_variants;
create policy product_variants_published_select on public.product_variants
for select to anon, authenticated
using (
  (exists (
    select 1 from public.products p
    join public.vendors v on v.id = p.vendor_id
    where p.id = product_variants.product_id and p.is_available and v.status = 'approved'
  ))
  or exists (
    select 1 from public.cart_items ci
    join public.carts c on c.id = ci.cart_id
    where ci.product_id = product_variants.product_id and c.user_id = auth.uid()
  )
);

revoke insert, update, delete on public.product_variants from anon, authenticated;
grant select on public.product_variants to anon, authenticated;
revoke insert, update, delete on public.order_items from anon, authenticated;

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
  variant_count integer;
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

  select count(*)::integer,
    count(*) filter (where pv.is_available)::integer
  into variant_count, active_variant_count
  from public.product_variants pv
  where pv.product_id = new.product_id;

  if variant_count > 0 then
    if active_variant_count = 0 then
      raise exception 'No price option is available' using errcode = '23514';
    end if;
    if new.variant_id is null then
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
    select pv.price_delta into variant_delta
    from public.product_variants pv
    where pv.id = new.variant_id
      and pv.product_id = new.product_id
      and pv.is_available
    for share;
    if not found then
      raise exception 'Selected price option is unavailable or does not belong to this product' using errcode = '23514';
    end if;
  elsif new.variant_id is not null then
    raise exception 'Selected price option does not belong to this product' using errcode = '23514';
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

revoke all on function public.validate_cart_item_inventory() from public, anon, authenticated;
drop trigger if exists cart_items_inventory_guard on public.cart_items;
create trigger cart_items_inventory_guard
before insert or update of cart_id, product_id, quantity, variant_id, unit_price on public.cart_items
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

  insert into public.parent_orders as po(customer_id,address_id,payment_method,status,subtotal,tax_amount,delivery_fee,total_amount,discount_amount,notes)
    values(v_customer,p_address_id,v_payment,'pending',v_subtotal,v_tax,0,v_subtotal+v_tax,0,nullif(trim(p_notes),''))
    returning po.id,po.order_number into v_parent_id,v_order_number;

  for v_vendor in
    select p.vendor_id,c.vendor_id as cart_vendor_id,c.coupon_id,v.inventory_mode,
      round(sum(ci.quantity*ci.unit_price),2) as subtotal,
      round(sum(ci.quantity*ci.unit_price*p.tax_rate/100),2) as tax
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
      select p.id,p.name,ci.quantity,ci.variant_id,
        coalesce(vr.name->>'ar',vr.name->>'en',null) as variant_name,
        ci.unit_price as unit_price,
        ci.quantity*ci.unit_price*p.tax_rate/100 as raw_item_tax,
        round(ci.quantity*ci.unit_price,2) as base_amount,
        (v_vendor.coupon_id is not null and (v_coupon.category_id is null or p.category_id=v_coupon.category_id) and (v_coupon.product_id is null or p.id=v_coupon.product_id)) as coupon_eligible,
        (v.inventory_mode='tracked') as inventory_tracked
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      join public.vendors v on v.id=p.vendor_id
      left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id and vr.is_available
      where c.user_id=v_customer and p.vendor_id=v_vendor.vendor_id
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
  delete from public.cart_items ci using public.carts c where ci.cart_id=c.id and c.user_id=v_customer;
  return query select v_parent_id,v_order_number,v_total;
end;
$$;

revoke all on function public.create_parent_order_with_options(uuid,text,text) from public, anon;
grant execute on function public.create_parent_order_with_options(uuid,text,text) to authenticated;

notify pgrst, 'reload schema';
