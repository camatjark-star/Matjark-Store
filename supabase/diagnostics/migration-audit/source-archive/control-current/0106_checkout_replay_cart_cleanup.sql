begin;

-- Keep the existing checkout/idempotency contract while cleaning up the exact
-- cart snapshot when a retry resolves to an already-created parent order.
alter function public.create_parent_order_with_options(uuid, text, text, text)
  rename to create_parent_order_with_options_idempotent_v1;

revoke all on function public.create_parent_order_with_options_idempotent_v1(uuid, text, text, text)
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
  v_order record;
  v_current_key text;
begin
  if v_customer is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  for v_order in
    select *
    from public.create_parent_order_with_options_idempotent_v1(
      p_address_id, p_notes, p_payment_method, p_idempotency_key
    )
  loop
    -- Lock the customer's cart before checking the digest. A different cart
    -- snapshot is never cleared, including items added after a previous order.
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

    if v_current_key = lower(p_idempotency_key) then
      delete from public.cart_items ci
      using public.carts c
      where ci.cart_id = c.id and c.user_id = v_customer;
    end if;

    return query select v_order.parent_order_id, v_order.order_number, v_order.total_amount;
  end loop;
end;
$$;

revoke all on function public.create_parent_order_with_options(uuid, text, text, text) from public, anon;
grant execute on function public.create_parent_order_with_options(uuid, text, text, text) to authenticated;

notify pgrst, 'reload schema';

commit;
