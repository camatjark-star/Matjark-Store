-- Additive marketplace upgrade. Existing rows and legacy order records stay intact.
alter table public.products add column if not exists slug text;
create unique index if not exists products_slug_unique on public.products(slug) where slug is not null;
create index if not exists products_public_latest on public.products(created_at desc) where is_available;
create index if not exists products_public_discounts on public.products(discount_price) where is_available and discount_price is not null;

alter table public.merchant_applications
  add column if not exists commercial_register text,
  add column if not exists tax_number text,
  add column if not exists national_id_front_path text,
  add column if not exists national_id_back_path text;

-- Supabase Storage provides the private bucket used for merchant verification files.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('vendor-documents','vendor-documents',false,20971520,array['image/png','image/jpeg','image/webp','application/pdf'])
on conflict (id) do nothing;
drop policy if exists merchant_documents_upload on storage.objects;
create policy merchant_documents_upload on storage.objects for insert to authenticated
with check (bucket_id='vendor-documents' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists merchant_documents_read on storage.objects;
create policy merchant_documents_read on storage.objects for select to authenticated
using (bucket_id='vendor-documents' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_admin()));
drop policy if exists merchant_documents_owner_update on storage.objects;
create policy merchant_documents_owner_update on storage.objects for update to authenticated
using (bucket_id='vendor-documents' and (storage.foldername(name))[1]=auth.uid()::text)
with check (bucket_id='vendor-documents' and (storage.foldername(name))[1]=auth.uid()::text);
drop policy if exists merchant_documents_owner_delete on storage.objects;
create policy merchant_documents_owner_delete on storage.objects for delete to authenticated
using (bucket_id='vendor-documents' and (storage.foldername(name))[1]=auth.uid()::text);

create table if not exists public.banners (
  id uuid primary key default gen_random_uuid(),
  title jsonb not null default '{}',
  image_desktop text not null,
  image_mobile text,
  target_url text,
  sort_order int not null default 0,
  is_active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint banners_date_range check (ends_at is null or starts_at is null or ends_at > starts_at)
);
create index if not exists banners_active_order on public.banners(sort_order, created_at desc)
  where is_active;
alter table public.banners enable row level security;
drop policy if exists banners_public_read on public.banners;
create policy banners_public_read on public.banners for select using (
  is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())
);
drop policy if exists banners_admin_write on public.banners;
create policy banners_admin_write on public.banners for all using (public.is_admin()) with check (public.is_admin());
drop trigger if exists trg_banners_updated_at on public.banners;
create trigger trg_banners_updated_at before update on public.banners
  for each row execute function public.set_updated_at();

create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, product_id)
);
alter table public.favorites enable row level security;
drop policy if exists favorites_owner_all on public.favorites;
create policy favorites_owner_all on public.favorites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create table if not exists public.parent_orders (
  id uuid primary key default gen_random_uuid(),
  order_number text unique not null default ('MJ-' || upper(substr(gen_random_uuid()::text, 1, 8))),
  customer_id uuid not null references public.profiles(id),
  address_id uuid not null references public.addresses(id),
  payment_method public.payment_method not null default 'cash',
  status public.order_status not null default 'pending',
  subtotal numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  delivery_fee numeric(12,2) not null default 0,
  total_amount numeric(12,2) not null default 0,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.orders add column if not exists parent_order_id uuid
  references public.parent_orders(id) on delete set null;
create index if not exists orders_parent_order on public.orders(parent_order_id);
alter table public.parent_orders enable row level security;
drop policy if exists parent_orders_related_read on public.parent_orders;
create policy parent_orders_related_read on public.parent_orders for select using (
  customer_id = auth.uid() or public.is_admin()
  or exists (select 1 from public.orders o where o.parent_order_id = id and public.owns_vendor(o.vendor_id))
);
drop trigger if exists trg_parent_orders_updated_at on public.parent_orders;
create trigger trg_parent_orders_updated_at before update on public.parent_orders
  for each row execute function public.set_updated_at();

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

  -- Lock product rows in a stable order, then validate and reserve stock.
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

  insert into public.parent_orders(customer_id,address_id,payment_method,status,subtotal,tax_amount,total_amount,notes)
  values(v_customer,p_address_id,'cash','pending',v_subtotal,v_tax,v_total,nullif(trim(p_notes),''))
  returning id, order_number into v_parent_id, v_order_number;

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

create or replace function public.get_best_selling_products(p_limit int default 8)
returns table (product_id uuid, units_sold bigint)
language sql stable security definer set search_path = ''
as $$
  select oi.product_id, sum(oi.quantity)::bigint
  from public.order_items oi
  join public.orders o on o.id=oi.order_id
  join public.products p on p.id=oi.product_id
  where p.is_available and o.status not in ('cancelled','refunded')
  group by oi.product_id
  order by sum(oi.quantity) desc
  limit greatest(1,least(coalesce(p_limit,8),24));
$$;
revoke all on function public.get_best_selling_products(int) from public;
grant execute on function public.get_best_selling_products(int) to anon, authenticated;
