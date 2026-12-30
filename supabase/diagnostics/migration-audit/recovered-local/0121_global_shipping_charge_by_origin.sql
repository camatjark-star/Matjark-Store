begin;

insert into public.app_settings(key,value)
values('global_shipping.customer_charge_rate_percent','70'::jsonb)
on conflict(key) do nothing;

alter table public.global_fulfillments
  add column if not exists origin_country_snapshot text;

create table if not exists public.global_order_shipping_groups (
  parent_order_id uuid not null references public.parent_orders(id) on delete cascade,
  origin_country text not null check (origin_country ~ '^[A-Z]{2}$'),
  supplier_shipping_egp numeric(14,2) not null check (supplier_shipping_egp>=0),
  customer_shipping_fee_egp numeric(14,2) not null check (customer_shipping_fee_egp>=0),
  charge_rate_percent numeric(5,2) not null check (charge_rate_percent between 0 and 100),
  created_at timestamptz not null default now(),
  primary key(parent_order_id,origin_country)
);

alter table public.global_order_shipping_groups enable row level security;
revoke all on public.global_order_shipping_groups from anon,authenticated;
grant select on public.global_order_shipping_groups to authenticated;
drop policy if exists global_order_shipping_groups_customer_read on public.global_order_shipping_groups;
create policy global_order_shipping_groups_customer_read
  on public.global_order_shipping_groups for select to authenticated
  using (exists(
    select 1 from public.parent_orders po
    where po.id=parent_order_id
      and (
        po.customer_id=auth.uid()
        or (
          public.is_active_account()
          and (
            public.current_app_role()='super_admin'::public.user_role
            or public.has_staff_permission('orders.manage')
            or public.has_staff_permission('catalog.manage')
          )
        )
      )
  ));

create or replace function public.calculate_global_customer_shipping_fee(
  p_supplier_shipping_egp numeric,
  p_rate_percent numeric
)
returns numeric
language plpgsql
immutable
set search_path=''
as $$
begin
  if p_supplier_shipping_egp is null or p_supplier_shipping_egp<0
    or p_rate_percent is null or p_rate_percent<0 or p_rate_percent>100 then
    raise exception 'Global customer shipping input is invalid' using errcode='22023';
  end if;
  return round(p_supplier_shipping_egp*p_rate_percent/100,2);
end;
$$;
revoke all on function public.calculate_global_customer_shipping_fee(numeric,numeric)
  from public,anon,authenticated;

create or replace function public.get_global_shipping_charge_rate()
returns numeric
language plpgsql
stable
security definer
set search_path=''
as $$
begin
  if auth.uid() is null or not public.is_active_account()
    or not (
      public.current_app_role()='super_admin'::public.user_role
      or public.has_staff_permission('catalog.manage')
    ) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  return coalesce(
    (select (setting.value #>> '{}')::numeric
      from public.app_settings setting
      where setting.key='global_shipping.customer_charge_rate_percent'),
    70
  );
end;
$$;
revoke all on function public.get_global_shipping_charge_rate() from public,anon;
grant execute on function public.get_global_shipping_charge_rate() to authenticated;

create or replace function public.set_global_shipping_charge_rate(p_rate_percent numeric)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
  v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account()
    or not (
      public.current_app_role()='super_admin'::public.user_role
      or public.has_staff_permission('catalog.manage')
    ) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_rate_percent is null or p_rate_percent<0 or p_rate_percent>100
    or round(p_rate_percent,2)<>p_rate_percent then
    raise exception 'Global shipping rate must be between 0 and 100 with at most two decimals'
      using errcode='22023';
  end if;

  insert into public.app_settings(key,value,updated_by,updated_at)
    values('global_shipping.customer_charge_rate_percent',to_jsonb(p_rate_percent),v_actor,now())
    on conflict(key) do update
      set value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(v_actor,'global_shipping_customer_rate_changed','app_setting',
      jsonb_build_object('rate_percent',p_rate_percent));
  return true;
end;
$$;
revoke all on function public.set_global_shipping_charge_rate(numeric) from public,anon;
grant execute on function public.set_global_shipping_charge_rate(numeric) to authenticated;

do $$
declare
  v_function regprocedure:='public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure;
  v_definition text;
  v_updated text;
begin
  v_definition:=pg_get_functiondef(v_function);
  if position('global_order_shipping_groups' in v_definition)>0
    and position('v_global_shipping_rate' in v_definition)>0 then
    return;
  end if;

  v_updated:=replace(
    v_definition,
    '  v_global_total numeric(12,2):=0;',
    '  v_global_total numeric(12,2):=0;'||E'\n'||
    '  v_global_delivery_total numeric(12,2):=0;'||E'\n'||
    '  v_global_shipping_rate numeric(5,2):=70;'||E'\n'||
    '  v_supplier_shipping_egp numeric(14,2):=0;'||E'\n'||
    '  v_supplier_delivery_fee numeric(12,2):=0;'||E'\n'||
    '  v_origin_shipping_egp numeric(14,2):=0;'||E'\n'||
    '  v_origin_customer_fee numeric(14,2):=0;'||E'\n'||
    '  v_last_supplier text;'
  );
  if v_updated=v_definition then
    raise exception 'Could not find checkout totals declarations; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    '  if p_payment_method not in (''cash'',''vodafone_cash'',''instapay'') then raise exception ''Unsupported payment method'' using errcode=''22023''; end if;',
    '  if p_payment_method not in (''cash'',''vodafone_cash'',''instapay'') then raise exception ''Unsupported payment method'' using errcode=''22023''; end if;'||E'\n'||
    '  select coalesce((select (setting.value #>> ''{}'')::numeric from public.app_settings setting where setting.key=''global_shipping.customer_charge_rate_percent''),70)'||E'\n'||
    '    into v_global_shipping_rate;'||E'\n'||
    '  if v_global_shipping_rate<0 or v_global_shipping_rate>100 then raise exception ''Global shipping rate is invalid'' using errcode=''22023''; end if;'
  );
  if v_updated=v_definition then
    raise exception 'Could not find checkout payment validation; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    '''supplier_id'',s.supplier_id,''provider_id'',s.provider_id,''currency'',s.supplier_currency,',
    '''supplier_id'',s.supplier_id,''provider_id'',s.provider_id,''currency'',s.supplier_currency,'||
    '''origin_country'',case when upper(coalesce(nullif(btrim(variant_source.cost_snapshot->>''warehouse_country''),''''),nullif(btrim(sup.source_country),''''),'''')) ~ ''^[A-Z]{2}$'' then upper(coalesce(nullif(btrim(variant_source.cost_snapshot->>''warehouse_country''),''''),nullif(btrim(sup.source_country),''''))) else ''ZZ'' end,'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global checkout supplier snapshot; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'join public.global_product_sources s on s.product_id=p.id left join public.product_variants vr',
    'join public.global_product_sources s on s.product_id=p.id join public.global_dropship_suppliers sup on sup.id=s.supplier_id left join public.product_variants vr'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global checkout supplier join; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    '  for v_group in select (x.value->>''supplier_id'')::uuid as supplier_id,min(x.value->>''provider_id'') as provider_id',
    '  if v_global_count>0 then'||E'\n'||
    '    insert into public.global_order_shipping_groups(parent_order_id,origin_country,supplier_shipping_egp,customer_shipping_fee_egp,charge_rate_percent)'||E'\n'||
    '      select v_parent_id,x.value->>''origin_country'','||E'\n'||
    '        round(sum((x.value->>''shipping_cost'')::numeric*(x.value->>''fx_rate'')::numeric*(x.value->>''quantity'')::integer),2),'||E'\n'||
    '        public.calculate_global_customer_shipping_fee(round(sum((x.value->>''shipping_cost'')::numeric*(x.value->>''fx_rate'')::numeric*(x.value->>''quantity'')::integer),2),v_global_shipping_rate),'||E'\n'||
    '        v_global_shipping_rate'||E'\n'||
    '      from jsonb_array_elements(v_global_rows) x'||E'\n'||
    '      group by x.value->>''origin_country'';'||E'\n'||
    '    select coalesce(sum(shipping_group.customer_shipping_fee_egp),0) into v_global_delivery_total'||E'\n'||
    '      from public.global_order_shipping_groups shipping_group where shipping_group.parent_order_id=v_parent_id;'||E'\n'||
    '  end if;'||E'\n'||
    '  for v_group in select (x.value->>''supplier_id'')::uuid as supplier_id,min(x.value->>''provider_id'') as provider_id,x.value->>''origin_country'' as origin_country'
  );
  if v_updated=v_definition then
    raise exception 'Could not find supplier checkout loop; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'from jsonb_array_elements(v_global_rows) x group by (x.value->>''supplier_id'')::uuid order by 1 loop',
    'from jsonb_array_elements(v_global_rows) x group by (x.value->>''supplier_id'')::uuid,x.value->>''origin_country'' order by 1,2 loop'
  );
  if v_updated=v_definition then
    raise exception 'Could not find supplier/origin checkout grouping; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    '    into v_supplier_total,v_supplier_tax from jsonb_array_elements(v_global_rows) x where (x.value->>''supplier_id'')::uuid=v_group.supplier_id;',
    '    into v_supplier_total,v_supplier_tax from jsonb_array_elements(v_global_rows) x where (x.value->>''supplier_id'')::uuid=v_group.supplier_id;'||E'\n'||
    '    select coalesce(sum((x.value->>''shipping_cost'')::numeric*(x.value->>''fx_rate'')::numeric*(x.value->>''quantity'')::integer),0)'||E'\n'||
    '      into v_supplier_shipping_egp from jsonb_array_elements(v_global_rows) x'||E'\n'||
    '      where (x.value->>''supplier_id'')::uuid=v_group.supplier_id;'||E'\n'||
    '    select shipping_group.customer_shipping_fee_egp into v_origin_customer_fee'||E'\n'||
    '      from public.global_order_shipping_groups shipping_group'||E'\n'||
    '      where shipping_group.parent_order_id=v_parent_id and shipping_group.origin_country=v_group.origin_country;'||E'\n'||
    '    select coalesce(sum((x.value->>''shipping_cost'')::numeric*(x.value->>''fx_rate'')::numeric*(x.value->>''quantity'')::integer),0)'||E'\n'||
    '      into v_origin_shipping_egp from jsonb_array_elements(v_global_rows) x'||E'\n'||
    '      where x.value->>''origin_country''=v_group.origin_country;'||E'\n'||
    '    select max(x.value->>''supplier_id'') into v_last_supplier'||E'\n'||
    '      from jsonb_array_elements(v_global_rows) x where x.value->>''origin_country''=v_group.origin_country;'||E'\n'||
    '    if v_origin_shipping_egp<=0 then'||E'\n'||
    '      v_supplier_delivery_fee:=0;'||E'\n'||
    '    elsif v_group.supplier_id::text=v_last_supplier then'||E'\n'||
    '      select v_origin_customer_fee-coalesce(sum(trunc(v_origin_customer_fee*supplier_group.shipping_egp/nullif(v_origin_shipping_egp,0),2)),0)'||E'\n'||
    '        into v_supplier_delivery_fee'||E'\n'||
    '        from ('||E'\n'||
    '          select x.value->>''supplier_id'' as supplier_id,'||E'\n'||
    '            sum((x.value->>''shipping_cost'')::numeric*(x.value->>''fx_rate'')::numeric*(x.value->>''quantity'')::integer) as shipping_egp'||E'\n'||
    '          from jsonb_array_elements(v_global_rows) x'||E'\n'||
    '          where x.value->>''origin_country''=v_group.origin_country'||E'\n'||
    '          group by x.value->>''supplier_id'''||E'\n'||
    '        ) supplier_group where supplier_group.supplier_id<>v_group.supplier_id::text;'||E'\n'||
    '    else'||E'\n'||
    '      v_supplier_delivery_fee:=trunc(v_origin_customer_fee*v_supplier_shipping_egp/nullif(v_origin_shipping_egp,0),2);'||E'\n'||
    '    end if;'
  );
  if v_updated=v_definition then
    raise exception 'Could not find supplier checkout totals; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'where (x.value->>''supplier_id'')::uuid=v_group.supplier_id',
    'where (x.value->>''supplier_id'')::uuid=v_group.supplier_id and x.value->>''origin_country''=v_group.origin_country'
  );
  if v_updated=v_definition then
    raise exception 'Could not scope supplier checkout rows by origin; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'where (value->>''supplier_id'')::uuid=v_group.supplier_id loop',
    'where (value->>''supplier_id'')::uuid=v_group.supplier_id and value->>''origin_country''=v_group.origin_country loop'
  );
  if v_updated=v_definition then
    raise exception 'Could not scope supplier order items by origin; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'v_supplier_total,v_supplier_tax,0,0,v_supplier_total+v_supplier_tax,nullif(btrim(p_notes),''''),''global'',''global'')',
    'v_supplier_total,v_supplier_tax,v_supplier_delivery_fee,0,v_supplier_total+v_supplier_tax+v_supplier_delivery_fee,nullif(btrim(p_notes),''''),''global'',''global'')'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global child order total; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'v_supplier_total+v_supplier_tax,''EGP'');',
    'v_supplier_total+v_supplier_tax+v_supplier_delivery_fee,''EGP'');'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global child payment amount; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'insert into public.global_fulfillments(order_id,supplier_id,provider_id,status,idempotency_key,items_snapshot,product_cost_snapshot,shipping_cost_snapshot,currency_snapshot,fx_rate_snapshot,expected_delivery_from,expected_delivery_to)',
    'insert into public.global_fulfillments(order_id,supplier_id,provider_id,origin_country_snapshot,status,idempotency_key,items_snapshot,product_cost_snapshot,shipping_cost_snapshot,currency_snapshot,fx_rate_snapshot,expected_delivery_from,expected_delivery_to)'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global fulfillment snapshot insert; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(
    v_definition,
    'select v_order_id,v_group.supplier_id,v_group.provider_id,''awaiting_purchase'',''global-fulfillment:''||v_order_id::text||'':''||v_group.supplier_id::text,',
    'select v_order_id,v_group.supplier_id,v_group.provider_id,v_group.origin_country,''awaiting_purchase'',''global-fulfillment:''||v_order_id::text||'':''||v_group.supplier_id::text||'':''||v_group.origin_country,'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global fulfillment snapshot values; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'v_global_total:=v_global_subtotal+v_global_tax;',
    'v_global_total:=v_global_subtotal+v_global_tax+v_global_delivery_total;'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global checkout total; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'update public.parent_orders set subtotal=subtotal+v_global_subtotal,tax_amount=tax_amount+v_global_tax,total_amount=total_amount+v_global_total where id=v_parent_id;',
    'update public.parent_orders set subtotal=subtotal+v_global_subtotal,tax_amount=tax_amount+v_global_tax,delivery_fee=delivery_fee+v_global_delivery_total,total_amount=total_amount+v_global_total where id=v_parent_id;'
  );
  if v_updated=v_definition then
    raise exception 'Could not find mixed checkout parent total; migration stopped';
  end if;

  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'update public.parent_orders set subtotal=v_global_subtotal,tax_amount=v_global_tax,total_amount=v_global_total where id=v_parent_id;',
    'update public.parent_orders set subtotal=v_global_subtotal,tax_amount=v_global_tax,delivery_fee=v_global_delivery_total,total_amount=v_global_total where id=v_parent_id;'
  );
  if v_updated=v_definition then
    raise exception 'Could not find global-only parent total; migration stopped';
  end if;

  execute v_updated;
end;
$$;

notify pgrst,'reload schema';
commit;
