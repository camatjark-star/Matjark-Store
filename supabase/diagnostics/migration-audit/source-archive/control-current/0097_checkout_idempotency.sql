begin;

alter table public.parent_orders
  add column if not exists idempotency_key text,
  add column if not exists idempotency_fingerprint text;

create unique index if not exists parent_orders_customer_idempotency_unique
  on public.parent_orders(customer_id, idempotency_key)
  where idempotency_key is not null;

alter function public.create_parent_order_with_options(uuid, text, text)
  rename to create_parent_order_with_options_unkeyed;

revoke all on function public.create_parent_order_with_options_unkeyed(uuid, text, text)
  from public, anon, authenticated;

create function public.create_parent_order_with_options(
  p_address_id uuid,
  p_notes text,
  p_payment_method text,
  p_idempotency_key text
)
returns table(parent_order_id uuid, order_number text, total_amount numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := auth.uid();
  v_existing_id uuid;
  v_existing_number text;
  v_existing_total numeric;
  v_existing_fingerprint text;
  v_operation_fingerprint text;
  v_current_key text;
  v_parent_id uuid;
  v_order_number text;
  v_total numeric;
begin
  if v_customer is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if p_idempotency_key is null or lower(p_idempotency_key) !~ '^[0-9a-f]{32}$' then
    raise exception 'A valid checkout operation key is required' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_customer::text || ':checkout:' || lower(p_idempotency_key), 0));
  v_operation_fingerprint := jsonb_build_array(p_address_id, coalesce(p_notes, ''), p_payment_method)::text;

  select po.id, po.order_number, po.total_amount, po.idempotency_fingerprint
    into v_existing_id, v_existing_number, v_existing_total, v_existing_fingerprint
  from public.parent_orders po
  where po.customer_id = v_customer
    and po.idempotency_key = lower(p_idempotency_key);

  if found then
    if v_existing_fingerprint is distinct from v_operation_fingerprint then
      raise exception 'Checkout idempotency key was reused with different checkout details' using errcode = '22023';
    end if;
    return query select v_existing_id, v_existing_number, v_existing_total;
    return;
  end if;

  -- Freeze the cart snapshot before validation so concurrent cart writes cannot
  -- change the items between key verification and the transactional checkout.
  perform c.id
  from public.carts c
  where c.user_id = v_customer
  order by c.id
  for update;

  perform ci.id
  from public.cart_items ci
  join public.carts c on c.id = ci.cart_id
  where c.user_id = v_customer
  order by ci.id
  for update of ci;

  select md5(
    v_customer::text || ':' || coalesce(
      string_agg(
        c.id::text || '/' || ci.id::text || '/' || coalesce(ci.variant_id::text, '') || '/' || ci.quantity::text || '/' || coalesce(c.coupon_id::text, ''),
        '|' order by c.id, ci.id
      ),
      'empty'
    )
  ) into v_current_key
  from public.carts c
  join public.cart_items ci on ci.cart_id = c.id
  where c.user_id = v_customer;

  if v_current_key <> lower(p_idempotency_key) then
    raise exception 'Checkout operation key does not match the current cart' using errcode = '22023';
  end if;

  select created.parent_order_id, created.order_number, created.total_amount
    into v_parent_id, v_order_number, v_total
  from public.create_parent_order_with_options_unkeyed(p_address_id, p_notes, p_payment_method) as created;

  if v_parent_id is null then
    raise exception 'Checkout did not create an order' using errcode = 'P0001';
  end if;

  update public.parent_orders po
    set idempotency_key = lower(p_idempotency_key), idempotency_fingerprint = v_operation_fingerprint
  where po.id = v_parent_id and po.customer_id = v_customer;

  if not found then
    raise exception 'Checkout order ownership changed' using errcode = '42501';
  end if;

  return query select v_parent_id, v_order_number, v_total;
end;
$$;

create or replace function public.create_parent_order(
  p_address_id uuid,
  p_notes text,
  p_payment_method text,
  p_idempotency_key text
)
returns table(parent_order_id uuid, order_number text, total_amount numeric)
language sql
security definer
set search_path = ''
as $$
  select * from public.create_parent_order_with_options(p_address_id, p_notes, p_payment_method, p_idempotency_key);
$$;

revoke all on function public.create_parent_order_with_options(uuid, text, text, text) from public, anon;
grant execute on function public.create_parent_order_with_options(uuid, text, text, text) to authenticated;
revoke all on function public.create_parent_order(uuid, text) from public, anon, authenticated;
revoke all on function public.create_parent_order(uuid, text, text, text) from public, anon;
grant execute on function public.create_parent_order(uuid, text, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;
