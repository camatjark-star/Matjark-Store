begin;

-- Full international freight is the separately charged shipping amount. The
-- deposit percentage applies only to that amount and is snapshotted per order.
insert into public.app_settings(key,value,updated_at)
values('global_shipping.customer_charge_rate_percent','100'::jsonb,now())
on conflict(key) do update set value=excluded.value,updated_at=excluded.updated_at;
insert into public.app_settings(key,value,updated_at)
values('global_shipping.cod_deposit_percent','50'::jsonb,now())
on conflict(key) do nothing;

create or replace function public.get_global_cod_deposit_percent()
returns numeric language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')) then
    raise exception 'Global checkout policy permission required' using errcode='42501';
  end if;
  return coalesce((select (value#>>'{}')::numeric from public.app_settings where key='global_shipping.cod_deposit_percent'),50);
end;
$$;
revoke all on function public.get_global_cod_deposit_percent() from public,anon;
grant execute on function public.get_global_cod_deposit_percent() to authenticated;

create or replace function public.set_global_cod_deposit_percent(p_percent numeric)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage')) then raise exception 'Catalog management permission required' using errcode='42501'; end if;
  if p_percent is null or p_percent<0 or p_percent>100 or round(p_percent,2)<>p_percent then
    raise exception 'Global COD deposit percent must be between zero and one hundred' using errcode='22023'; end if;
  insert into public.app_settings(key,value,updated_by,updated_at)
    values('global_shipping.cod_deposit_percent',to_jsonb(p_percent),v_actor,now())
    on conflict(key) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(v_actor,'global_cod_deposit_percent_changed','app_setting',jsonb_build_object('percent',p_percent));
  return true;
end;
$$;
revoke all on function public.set_global_cod_deposit_percent(numeric) from public,anon;
grant execute on function public.set_global_cod_deposit_percent(numeric) to authenticated;

create or replace function public.global_apply_separate_shipping_price(p_product_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_source public.global_product_sources%rowtype;
  v_base_item numeric(14,2);
  v_variant record;
  v_variant_total numeric(14,2);
  v_variant_shipping numeric(14,2);
begin
  select * into v_source from public.global_product_sources where product_id=p_product_id for update;
  if not found then raise exception 'Global product source was not found' using errcode='P0002'; end if;
  v_base_item:=round(v_source.sale_price_snapshot-round(v_source.international_shipping_cost*v_source.fx_rate,2),2);
  if v_base_item<=0 then raise exception 'Global product item price must remain positive after separating freight' using errcode='23514'; end if;
  update public.products set price=v_base_item,
    discount_price=case when discount_price is null then null else greatest(0,round(discount_price-round(v_source.international_shipping_cost*v_source.fx_rate,2),2)) end,
    updated_at=now() where id=p_product_id and catalog_scope='global';
  for v_variant in select value,ordinality from jsonb_array_elements(v_source.source_variants) with ordinality order by ordinality loop
    v_variant_total:=coalesce(nullif(v_variant.value->>'sale_price','')::numeric,v_source.sale_price_snapshot);
    v_variant_shipping:=round(coalesce(nullif(v_variant.value->'source_cost_snapshot'->>'shipping','')::numeric,v_source.international_shipping_cost)
      *coalesce(nullif(v_variant.value->'source_cost_snapshot'->>'fx_rate','')::numeric,v_source.fx_rate),2);
    if v_variant_total-v_variant_shipping<=0 then raise exception 'Global option item price must remain positive after separating freight' using errcode='23514'; end if;
    update public.product_variants set price_delta=round((v_variant_total-v_variant_shipping)-v_base_item,2)
      where product_id=p_product_id and sort_order=v_variant.ordinality-1;
  end loop;
  update public.global_product_sources set pricing_rule_snapshot=pricing_rule_snapshot||jsonb_build_object(
    'shipping_split_version',1,'separate_customer_shipping',true),updated_at=now() where product_id=p_product_id;
  return true;
end;
$$;
revoke all on function public.global_apply_separate_shipping_price(uuid) from public,anon,authenticated;

-- Normalize old products exactly once. The saved sale_price_snapshot remains
-- the original total used for pricing and audit; product.price becomes goods only.
do $$
declare v_product record;
begin
  for v_product in
    select s.product_id from public.global_product_sources s
    join public.products p on p.id=s.product_id and p.catalog_scope='global'
    where coalesce(s.pricing_rule_snapshot->>'shipping_split_version','')<>'1'
      and p.price>round(s.international_shipping_cost*s.fx_rate,2)
  loop
    perform public.global_apply_separate_shipping_price(v_product.product_id);
  end loop;
end;
$$;

alter function public.create_global_catalog_product(jsonb)
  rename to create_global_catalog_product_embedded_shipping;
revoke all on function public.create_global_catalog_product_embedded_shipping(jsonb) from public,anon,authenticated;
create or replace function public.create_global_catalog_product(p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_product uuid;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  v_product:=public.create_global_catalog_product_embedded_shipping(p_input);
  perform public.global_apply_separate_shipping_price(v_product);
  return v_product;
end;
$$;
revoke all on function public.create_global_catalog_product(jsonb) from public,anon;
grant execute on function public.create_global_catalog_product(jsonb) to authenticated;

-- Price edits and import paths share the same split so freight cannot be
-- reintroduced into products.price after checkout starts charging it separately.
alter function public.update_global_product_pricing_and_supply_costs(uuid,numeric,numeric,numeric,numeric,text)
  rename to update_global_product_pricing_and_supply_costs_embedded_shipping;
revoke all on function public.update_global_product_pricing_and_supply_costs_embedded_shipping(uuid,numeric,numeric,numeric,numeric,text)
  from public,anon,authenticated;
create or replace function public.update_global_product_pricing_and_supply_costs(
  p_product_id uuid,p_shipping_cost numeric,p_fx_rate numeric,p_profit_percent numeric,p_sale_price numeric,p_price_mode text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_ok boolean;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  v_ok:=public.update_global_product_pricing_and_supply_costs_embedded_shipping(
    p_product_id,p_shipping_cost,p_fx_rate,p_profit_percent,
    case when p_price_mode='sale_price' then p_sale_price+round(p_shipping_cost*p_fx_rate,2) else p_sale_price end,
    p_price_mode);
  perform public.global_apply_separate_shipping_price(p_product_id);
  return v_ok;
end;
$$;
revoke all on function public.update_global_product_pricing_and_supply_costs(uuid,numeric,numeric,numeric,numeric,text) from public,anon;
grant execute on function public.update_global_product_pricing_and_supply_costs(uuid,numeric,numeric,numeric,numeric,text) to authenticated;

create table if not exists public.global_order_payment_allocations (
  order_id uuid primary key references public.orders(id) on delete restrict,
  parent_order_id uuid not null references public.parent_orders(id) on delete restrict,
  payment_mode text not null check (payment_mode in ('cod','prepaid')),
  product_amount_egp numeric(14,2) not null check (product_amount_egp>=0),
  tax_amount_egp numeric(14,2) not null check (tax_amount_egp>=0),
  international_shipping_egp numeric(14,2) not null check (international_shipping_egp>=0),
  deposit_percent_snapshot numeric(5,2) not null check (deposit_percent_snapshot between 0 and 100),
  amount_due_now_egp numeric(14,2) not null check (amount_due_now_egp>=0),
  amount_due_at_delivery_egp numeric(14,2) not null check (amount_due_at_delivery_egp>=0),
  deposit_payment_method text not null check (deposit_payment_method in ('cash','vodafone_cash','instapay')),
  policy_version integer not null default 1,
  policy_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  check (round(product_amount_egp+tax_amount_egp+international_shipping_egp,2)=
    round(amount_due_now_egp+amount_due_at_delivery_egp,2))
);
create index if not exists global_order_payment_allocations_parent_idx
  on public.global_order_payment_allocations(parent_order_id);
alter table public.global_order_payment_allocations enable row level security;
revoke all on public.global_order_payment_allocations from anon,authenticated;
grant select on public.global_order_payment_allocations to authenticated;
drop policy if exists global_order_payment_allocations_customer_read on public.global_order_payment_allocations;
create policy global_order_payment_allocations_customer_read on public.global_order_payment_allocations for select to authenticated
  using (exists(select 1 from public.orders o where o.id=order_id and o.customer_id=auth.uid()) or
    (public.is_active_account() and (public.is_admin() or public.has_staff_permission('payments.manage') or public.has_staff_permission('orders.manage'))));

create or replace function public.snapshot_global_order_payment_allocations(
  p_parent_order_id uuid,p_payment_mode text,p_deposit_payment_method text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_percent numeric(5,2);
  v_order record; v_existing public.global_order_payment_allocations%rowtype;
  v_shipping numeric(14,2); v_product numeric(14,2); v_due_now numeric(14,2); v_due_delivery numeric(14,2);
  v_method text; v_enabled boolean;
begin
  if v_actor is null or not public.is_active_account() or p_payment_mode not in ('cod','prepaid')
    or p_deposit_payment_method not in ('cash','vodafone_cash','instapay') then
    raise exception 'Global payment allocation input is invalid' using errcode='22023';
  end if;
  if not exists(select 1 from public.parent_orders where id=p_parent_order_id and customer_id=v_actor) then
    raise exception 'Parent order was not found' using errcode='P0002';
  end if;
  v_percent:=coalesce((select (value#>>'{}')::numeric from public.app_settings where key='global_shipping.cod_deposit_percent'),50);
  if v_percent<0 or v_percent>100 then raise exception 'Global COD deposit policy is invalid' using errcode='23514'; end if;
  for v_order in
    select o.id,o.parent_order_id,o.subtotal,o.tax_amount,o.delivery_fee,o.total_amount
    from public.orders o where o.parent_order_id=p_parent_order_id and o.fulfillment_type='global' order by o.id for update
  loop
    select * into v_existing from public.global_order_payment_allocations where order_id=v_order.id for update;
    if found then
      if v_existing.payment_mode<>p_payment_mode or v_existing.deposit_payment_method<>p_deposit_payment_method then
        raise exception 'Checkout idempotency key was reused with different global payment details' using errcode='22023';
      end if;
      continue;
    end if;
    v_product:=round(v_order.subtotal,2);
    v_shipping:=round(v_order.delivery_fee,2);
    if p_payment_mode='cod' then
      v_due_now:=round(v_shipping*v_percent/100,2);
      v_due_delivery:=round(v_order.total_amount-v_due_now,2);
      if v_due_now>0 and p_deposit_payment_method='cash' then
        raise exception 'An electronic method is required for a global COD shipping deposit' using errcode='22023';
      end if;
      if v_due_now>0 then
        select coalesce((setting.value#>>'{}')::boolean,false) into v_enabled
        from public.app_settings setting where setting.key='payments.'||p_deposit_payment_method||'.enabled';
        if not coalesce(v_enabled,false) then raise exception 'Global COD deposit payment method is disabled' using errcode='23514'; end if;
      end if;
      v_method:=case when v_due_now>0 then p_deposit_payment_method else 'cash' end;
    else
      v_due_now:=round(v_order.total_amount,2);
      v_due_delivery:=0;
      v_method:=p_deposit_payment_method;
    end if;
    insert into public.global_order_payment_allocations(order_id,parent_order_id,payment_mode,product_amount_egp,tax_amount_egp,
      international_shipping_egp,deposit_percent_snapshot,amount_due_now_egp,amount_due_at_delivery_egp,deposit_payment_method,policy_snapshot)
    values(v_order.id,v_order.parent_order_id,p_payment_mode,v_product,v_order.tax_amount,v_shipping,v_percent,v_due_now,v_due_delivery,v_method,
      jsonb_build_object('version',1,'deposit_percent',v_percent,'shipping_charge_rate_percent',
        coalesce((select (value#>>'{}')::numeric from public.app_settings where key='global_shipping.customer_charge_rate_percent'),100),
        'product_price_excludes_international_shipping',true));
    update public.payments set amount=v_due_now,method=v_method::public.payment_method
      where order_id=v_order.id and status in ('pending','failed');
    if not found then raise exception 'Global checkout payment row is missing' using errcode='23514'; end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.snapshot_global_order_payment_allocations(uuid,text,text) from public,anon,authenticated;

create or replace function public.create_parent_order_with_global_cod_deposit(
  p_address_id uuid,p_notes text,p_idempotency_key text,p_deposit_payment_method text
)
returns table(parent_order_id uuid,order_number text,total_amount numeric)
language plpgsql security definer set search_path='' as $$
declare v_result record;
begin
  if p_deposit_payment_method not in ('vodafone_cash','instapay','cash') then raise exception 'Deposit payment method is invalid' using errcode='22023'; end if;
  select * into v_result from public.create_parent_order_with_options_before_global_policy(
    p_address_id,p_notes,'cash',p_idempotency_key);
  if not exists(select 1 from public.orders where parent_order_id=v_result.parent_order_id and fulfillment_type='global') then
    raise exception 'Global COD checkout requires at least one global order' using errcode='23514';
  end if;
  perform public.snapshot_global_order_payment_allocations(v_result.parent_order_id,'cod',p_deposit_payment_method);
  return query select v_result.parent_order_id,v_result.order_number,v_result.total_amount;
end;
$$;
revoke all on function public.create_parent_order_with_global_cod_deposit(uuid,text,text,text) from public,anon;
grant execute on function public.create_parent_order_with_global_cod_deposit(uuid,text,text,text) to authenticated;

alter function public.create_parent_order_with_options(uuid,text,text,text)
  rename to create_parent_order_with_options_before_global_policy;
revoke all on function public.create_parent_order_with_options_before_global_policy(uuid,text,text,text) from public,anon,authenticated;
create or replace function public.create_parent_order_with_options(
  p_address_id uuid,p_notes text,p_payment_method text,p_idempotency_key text
)
returns table(parent_order_id uuid,order_number text,total_amount numeric)
language plpgsql security definer set search_path='' as $$
declare v_result record;
begin
  select * into v_result from public.create_parent_order_with_options_before_global_policy(
    p_address_id,p_notes,p_payment_method,p_idempotency_key);
  if p_payment_method='cash' then
    perform public.snapshot_global_order_payment_allocations(v_result.parent_order_id,'cod','cash');
  else
    perform public.snapshot_global_order_payment_allocations(v_result.parent_order_id,'prepaid',p_payment_method);
  end if;
  return query select v_result.parent_order_id,v_result.order_number,v_result.total_amount;
end;
$$;
revoke all on function public.create_parent_order_with_options(uuid,text,text,text) from public,anon;
grant execute on function public.create_parent_order_with_options(uuid,text,text,text) to authenticated;

create or replace function public.create_parent_order(
  p_address_id uuid,p_notes text,p_payment_method text,p_idempotency_key text
)
returns table(parent_order_id uuid,order_number text,total_amount numeric)
language sql security definer set search_path='' as $$
  select * from public.create_parent_order_with_options(p_address_id,p_notes,p_payment_method,p_idempotency_key);
$$;
revoke all on function public.create_parent_order(uuid,text,text,text) from public,anon;
grant execute on function public.create_parent_order(uuid,text,text,text) to authenticated;

create or replace function public.get_global_checkout_payment_preview()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_customer uuid:=auth.uid(); v_rate numeric(5,2); v_percent numeric(5,2);
  v_items numeric(14,2); v_shipping numeric(14,2); v_has_global boolean;
begin
  if v_customer is null or not public.is_active_account() then raise exception 'Authentication required' using errcode='42501'; end if;
  select coalesce((select (value#>>'{}')::numeric from public.app_settings where key='global_shipping.customer_charge_rate_percent'),100),
    coalesce((select (value#>>'{}')::numeric from public.app_settings where key='global_shipping.cod_deposit_percent'),50)
    into v_rate,v_percent;
  if v_rate<0 or v_rate>100 or v_percent<0 or v_percent>100 then raise exception 'Global checkout policy is invalid' using errcode='23514'; end if;
  with lines as (
    select ci.quantity,p.price,p.discount_price,coalesce(pv.price_delta,0) as price_delta,
      coalesce(nullif(vsource.value->'source_cost_snapshot'->>'shipping','')::numeric,s.international_shipping_cost) as shipping_cost,
      coalesce(nullif(vsource.value->'source_cost_snapshot'->>'fx_rate','')::numeric,s.fx_rate) as fx_rate,
      coalesce(nullif(vsource.value->'source_cost_snapshot'->>'warehouse_country',''),nullif(sup.source_country,''),'ZZ') as origin_country
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    join public.global_product_sources s on s.product_id=p.id join public.global_dropship_suppliers sup on sup.id=s.supplier_id
    left join public.product_variants pv on pv.id=ci.variant_id and pv.product_id=p.id
    left join lateral (select item.value from jsonb_array_elements(s.source_variants) with ordinality item(value,ordinality)
      where pv.id is not null and item.ordinality=pv.sort_order+1 limit 1) vsource on true
    where c.user_id=v_customer and p.catalog_scope='global'
  ), origin_shipping as (
    select origin_country,round(sum(shipping_cost*fx_rate*quantity),2) as amount from lines group by origin_country
  )
  select exists(select 1 from lines),coalesce((select round(sum((case when discount_price is not null and discount_price<price then discount_price else price end+price_delta)*quantity),2) from lines),0),
    coalesce((select round(sum(public.calculate_global_customer_shipping_fee(amount,v_rate)),2) from origin_shipping),0)
    into v_has_global,v_items,v_shipping;
  return jsonb_build_object('has_global_items',v_has_global,'product_amount_egp',v_items,'international_shipping_egp',v_shipping,
    'cod_deposit_percent',v_percent,'cod_deposit_egp',round(v_shipping*v_percent/100,2),
    'cod_due_at_delivery_egp',round(v_items+v_shipping-round(v_shipping*v_percent/100,2),2),
    'prepaid_due_now_egp',round(v_items+v_shipping,2));
end;
$$;
revoke all on function public.get_global_checkout_payment_preview() from public,anon;
grant execute on function public.get_global_checkout_payment_preview() to authenticated;

notify pgrst,'reload schema';
commit;
