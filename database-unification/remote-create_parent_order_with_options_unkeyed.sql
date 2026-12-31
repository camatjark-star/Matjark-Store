CREATE OR REPLACE FUNCTION public.create_parent_order_with_options_unkeyed(p_address_id uuid, p_notes text, p_payment_method text)
 RETURNS TABLE(parent_order_id uuid, order_number text, total_amount numeric)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_customer uuid:=auth.uid();
  v_global_rows jsonb:='[]'::jsonb;
  v_global_count integer:=0;
  v_local_count integer:=0;
  v_parent_id uuid;
  v_order_number text;
  v_total numeric(12,2):=0;
  v_global_subtotal numeric(12,2):=0;
  v_global_tax numeric(12,2):=0;
  v_global_total numeric(12,2):=0;
  v_global_delivery_total numeric(12,2):=0;
  v_global_shipping_rate numeric(5,2):=70;
  v_supplier_shipping_egp numeric(14,2):=0;
  v_supplier_delivery_fee numeric(12,2):=0;
  v_origin_shipping_egp numeric(14,2):=0;
  v_origin_customer_fee numeric(14,2):=0;
  v_last_supplier text;
  v_payment_enabled boolean:=false;
  v_group record;
  v_money_group record;
  v_line jsonb;
  v_order_id uuid;
  v_fulfillment_id uuid;
  v_supplier_total numeric(12,2);
  v_supplier_tax numeric(12,2);
  v_cod_deposit_rate numeric(5,2):=50;
  v_cod_deposit_method text;
  v_shipping_deposit numeric(12,2):=0;
  v_updated integer;
begin
  if v_customer is null or not public.is_active_account() then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_payment_method not in ('cash','vodafone_cash','instapay') then raise exception 'Unsupported payment method' using errcode='22023'; end if;
  select coalesce((select (setting.value #>> '{}')::numeric from public.app_settings setting where setting.key='global_shipping.customer_charge_rate_percent'),70)
    into v_global_shipping_rate;
  if v_global_shipping_rate<0 or v_global_shipping_rate>100 then raise exception 'Global shipping rate is invalid' using errcode='22023'; end if;
  select coalesce((select (setting.value #>> '{}')::numeric from public.app_settings setting where setting.key='global_shipping.cod_deposit.rate_percent'),50),
    (select setting.value #>> '{}' from public.app_settings setting where setting.key='global_shipping.cod_deposit.payment_method')
    into v_cod_deposit_rate,v_cod_deposit_method;
  if v_cod_deposit_rate<0 or v_cod_deposit_rate>100 then raise exception 'Global COD deposit rate is invalid' using errcode='22023'; end if;
  if not exists(select 1 from public.addresses a where a.id=p_address_id and a.user_id=v_customer) then raise exception 'A valid delivery address is required' using errcode='42501'; end if;
  select coalesce((s.value #>> '{}')::boolean,false) into v_payment_enabled from public.app_settings s where s.key='payments.'||p_payment_method||'.enabled';
  if not coalesce(v_payment_enabled,false) then raise exception 'Payment method is disabled'; end if;
  perform c.id from public.carts c where c.user_id=v_customer order by c.id for update;
  perform ci.id from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer order by ci.id for update of ci;
  select count(*)::integer into v_global_count from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id where c.user_id=v_customer and p.catalog_scope='global';
  select count(*)::integer into v_local_count from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id where c.user_id=v_customer and p.catalog_scope='local';
  if v_global_count+v_local_count=0 then raise exception 'Your cart is empty'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item_id',ci.id,'cart_id',ci.cart_id,'product_id',p.id,'variant_id',ci.variant_id,'quantity',ci.quantity,
      'supplier_id',s.supplier_id,'provider_id',s.provider_id,'category_id',p.category_id,'warehouse_external_id',coalesce(nullif(variant_source.cost_snapshot->>'warehouse_id',''),nullif(variant_source.cost_snapshot->>'source_warehouse_id',''),''),'currency',s.supplier_currency,'origin_country',case when upper(coalesce(nullif(btrim(variant_source.cost_snapshot->>'warehouse_country'),''),nullif(btrim(sup.source_country),''),'')) ~ '^[A-Z]{2}$' then upper(coalesce(nullif(btrim(variant_source.cost_snapshot->>'warehouse_country'),''),nullif(btrim(sup.source_country),''))) else 'ZZ' end,
      'supplier_cost',coalesce(nullif(variant_source.cost_snapshot->>'supplier_cost','')::numeric,s.supplier_cost),
      'shipping_cost',coalesce(nullif(variant_source.cost_snapshot->>'shipping','')::numeric,s.international_shipping_cost),
      'fx_rate',coalesce(nullif(variant_source.cost_snapshot->>'fx_rate','')::numeric,s.fx_rate),
      'landed_cost',coalesce(nullif(variant_source.cost_snapshot->>'landed_cost','')::numeric,s.landed_cost_snapshot),'sale_snapshot',s.sale_price_snapshot,
      'unit_price',round((case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end
        +coalesce(vr.price_delta,0)),2),'tax_rate',p.tax_rate,'product_name',p.name,'variant_name',vr.name,'eta_min',p.global_eta_days_min,'eta_max',p.global_eta_days_max)), '[]'::jsonb)
    into v_global_rows
  from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
  join public.global_product_sources s on s.product_id=p.id join public.global_dropship_suppliers sup on sup.id=s.supplier_id left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id
  left join lateral (
    select source_variant.value->'source_cost_snapshot' as cost_snapshot
    from jsonb_array_elements(s.source_variants) with ordinality as source_variant(value,ordinality)
    where vr.id is not null and source_variant.ordinality=vr.sort_order+1 limit 1
  ) variant_source on true
  where c.user_id=v_customer and p.catalog_scope='global';
  if v_global_count>0 and exists(
    select 1 from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.global_product_sources s on s.product_id=p.id left join public.global_dropship_suppliers sup on sup.id=s.supplier_id
    where c.user_id=v_customer and p.catalog_scope='global'
      and (c.vendor_id is not null or c.coupon_id is not null or p.admin_deleted_at is not null or not p.is_available or p.stock_quantity<ci.quantity or s.source_status<>'published' or sup.status<>'active')
  ) then raise exception 'Global product availability changed'; end if;
  if v_global_count>0 and exists(
    select 1 from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id and vr.is_available
    where c.user_id=v_customer and p.catalog_scope='global' and ((ci.variant_id is not null and vr.id is null) or (ci.variant_id is null and exists(select 1 from public.product_variants x where x.product_id=p.id and x.is_available)))
  ) then raise exception 'Select an available global product price option'; end if;
  if v_global_count>0 then perform public.assert_global_moq(v_global_rows); end if;
  delete from public.cart_items ci using public.carts c,public.products p where ci.cart_id=c.id and p.id=ci.product_id and c.user_id=v_customer and p.catalog_scope='global';
  if v_local_count>0 then
    select x.parent_order_id,x.order_number,x.total_amount into v_parent_id,v_order_number,v_total
      from public.create_parent_order_with_options_local(p_address_id,p_notes,p_payment_method) x;
  else
    insert into public.parent_orders as parent_order(customer_id,address_id,payment_method,status,subtotal,tax_amount,delivery_fee,total_amount,discount_amount,notes)
      values(v_customer,p_address_id,p_payment_method::public.payment_method,'pending',0,0,0,0,0,nullif(btrim(p_notes),''))
      returning parent_order.id,parent_order.order_number into v_parent_id,v_order_number;
  end if;
  if v_global_count>0 then
    insert into public.global_order_shipping_groups(parent_order_id,origin_country,supplier_shipping_egp,customer_shipping_fee_egp,charge_rate_percent)
      select v_parent_id,x.value->>'origin_country',
        round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),
        public.calculate_global_customer_shipping_fee(round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),v_global_shipping_rate),
        v_global_shipping_rate
      from jsonb_array_elements(v_global_rows) x
      group by x.value->>'origin_country';
    select coalesce(sum(shipping_group.customer_shipping_fee_egp),0) into v_global_delivery_total
      from public.global_order_shipping_groups shipping_group where shipping_group.parent_order_id=v_parent_id;
  end if;
  for v_group in select (x.value->>'supplier_id')::uuid as supplier_id,min(x.value->>'provider_id') as provider_id,x.value->>'origin_country' as origin_country
    from jsonb_array_elements(v_global_rows) x group by (x.value->>'supplier_id')::uuid,x.value->>'origin_country' order by 1,2 loop
    select round(sum((x.value->>'unit_price')::numeric*(x.value->>'quantity')::integer),2),
      sum(round((x.value->>'unit_price')::numeric*(x.value->>'quantity')::integer*(x.value->>'tax_rate')::numeric/100,2))
      into v_supplier_total,v_supplier_tax from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country;
    select coalesce(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),0)
      into v_supplier_shipping_egp from jsonb_array_elements(v_global_rows) x
      where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country;
    select shipping_group.customer_shipping_fee_egp into v_origin_customer_fee
      from public.global_order_shipping_groups shipping_group
      where shipping_group.parent_order_id=v_parent_id and shipping_group.origin_country=v_group.origin_country;
    select coalesce(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),0)
      into v_origin_shipping_egp from jsonb_array_elements(v_global_rows) x
      where x.value->>'origin_country'=v_group.origin_country;
    select max(x.value->>'supplier_id') into v_last_supplier
      from jsonb_array_elements(v_global_rows) x where x.value->>'origin_country'=v_group.origin_country;
    if v_origin_shipping_egp<=0 then
      v_supplier_delivery_fee:=0;
    elsif v_group.supplier_id::text=v_last_supplier then
      select v_origin_customer_fee-coalesce(sum(trunc(v_origin_customer_fee*supplier_group.shipping_egp/nullif(v_origin_shipping_egp,0),2)),0)
        into v_supplier_delivery_fee
        from (
          select x.value->>'supplier_id' as supplier_id,
            sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer) as shipping_egp
          from jsonb_array_elements(v_global_rows) x
          where x.value->>'origin_country'=v_group.origin_country
          group by x.value->>'supplier_id'
        ) supplier_group where supplier_group.supplier_id<>v_group.supplier_id::text;
    else
      v_supplier_delivery_fee:=trunc(v_origin_customer_fee*v_supplier_shipping_egp/nullif(v_origin_shipping_egp,0),2);
    end if;
    perform set_config('matjark.global_checkout_rpc','on',true);
    insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_driver_type,fulfillment_type)
      values(v_parent_id,v_customer,null,p_address_id,'pending',p_payment_method::public.payment_method,'pending',v_supplier_total,v_supplier_tax,v_supplier_delivery_fee,0,v_supplier_total+v_supplier_tax+v_supplier_delivery_fee,nullif(btrim(p_notes),''),'global','global') returning id into v_order_id;
    perform set_config('matjark.global_checkout_rpc','off',true);
    for v_line in select value from jsonb_array_elements(v_global_rows) where (value->>'supplier_id')::uuid=v_group.supplier_id and value->>'origin_country'=v_group.origin_country loop
      insert into public.order_items(order_id,product_id,variant_id,variant_name,product_name,quantity,unit_price,tax_amount,discount_amount,total_amount,inventory_tracked)
        values(v_order_id,(v_line->>'product_id')::uuid,nullif(v_line->>'variant_id','')::uuid,
          case when v_line->'variant_name'='null'::jsonb then null else coalesce(v_line->'variant_name'->>'ar',v_line->'variant_name'->>'en') end,
          v_line->'product_name',(v_line->>'quantity')::integer,(v_line->>'unit_price')::numeric,
          round((v_line->>'unit_price')::numeric*(v_line->>'quantity')::integer*(v_line->>'tax_rate')::numeric/100,2),0,
          round((v_line->>'unit_price')::numeric*(v_line->>'quantity')::integer*(1+(v_line->>'tax_rate')::numeric/100),2),true);
    end loop;
    
    if p_payment_method='cash' and v_global_count>0 then
      v_shipping_deposit:=public.calculate_global_shipping_cod_deposit(v_supplier_delivery_fee,v_cod_deposit_rate);
      if v_shipping_deposit>0 then
        if v_cod_deposit_method not in ('instapay','vodafone_cash') or not coalesce((
          select (setting.value #>> '{}')::boolean from public.app_settings setting
          where setting.key='payments.'||v_cod_deposit_method||'.enabled'
        ),false) then
          raise exception 'Global COD deposit transfer method is not configured and enabled' using errcode='23514';
        end if;
      end if;
      if v_supplier_total+v_supplier_tax+v_supplier_delivery_fee-v_shipping_deposit>0 then
        insert into public.payments(order_id,method,status,amount,currency,payment_component,raw_response)
          values(v_order_id,'cash'::public.payment_method,'pending',v_supplier_total+v_supplier_tax+v_supplier_delivery_fee-v_shipping_deposit,'EGP',
            'cash_on_delivery_balance',jsonb_build_object('cod_shipping_deposit_rate_percent',v_cod_deposit_rate,'customer_shipping_fee_snapshot_egp',v_supplier_delivery_fee));
      end if;
      if v_shipping_deposit>0 then
        insert into public.payments(order_id,method,status,amount,currency,payment_component,raw_response)
          values(v_order_id,v_cod_deposit_method::public.payment_method,'pending',v_shipping_deposit,'EGP',
            'global_shipping_deposit',jsonb_build_object('cod_shipping_deposit_rate_percent',v_cod_deposit_rate,'customer_shipping_fee_snapshot_egp',v_supplier_delivery_fee));
      end if;
    else
      insert into public.payments(order_id,method,status,amount,currency,payment_component)
        values(v_order_id,p_payment_method::public.payment_method,'pending',v_supplier_total+v_supplier_tax+v_supplier_delivery_fee,'EGP','order_total');
    end if;
    
    insert into public.global_fulfillments(order_id,supplier_id,provider_id,origin_country_snapshot,status,idempotency_key,items_snapshot,product_cost_snapshot,shipping_cost_snapshot,currency_snapshot,fx_rate_snapshot,expected_delivery_from,expected_delivery_to)
      select v_order_id,v_group.supplier_id,v_group.provider_id,v_group.origin_country,'awaiting_purchase','global-fulfillment:'||v_order_id::text||':'||v_group.supplier_id::text||':'||v_group.origin_country,
        jsonb_agg(jsonb_build_object('product_id',x.value->>'product_id','variant_id',x.value->>'variant_id','quantity',x.value->>'quantity','sale_unit_price',x.value->>'unit_price','supplier_cost',x.value->>'supplier_cost','international_shipping_cost',x.value->>'shipping_cost','currency',x.value->>'currency','fx_rate',x.value->>'fx_rate','landed_cost',x.value->>'landed_cost','product_name',x.value->'product_name') order by x.value->>'product_id'),
        round(sum((x.value->>'supplier_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),
        round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),
        'EGP',1,
        current_date+min((x.value->>'eta_min')::integer),current_date+max((x.value->>'eta_max')::integer)
      from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country
      returning id into v_fulfillment_id;
    insert into public.notifications(user_id,order_id,title,body,category,recipient_role,required_permission,dedupe_key,data)
      select p.id,v_order_id,jsonb_build_object('ar','طلب توريد عالمي يحتاج مراجعة','en','Global supplier purchase needs review'),
        jsonb_build_object('ar','وصل طلب عالمي جديد ويحتاج اعتماد الشراء اليدوي من لوحة التوريد.','en','A global order is waiting for manual supplier purchase approval.'),
        'admin_system','admin'::public.user_role,'orders.manage','global-purchase-review:'||v_fulfillment_id::text,
        jsonb_build_object('order_id',v_order_id,'fulfillment_id',v_fulfillment_id,'href','/admin/dropshipping/orders')
      from public.profiles p where p.role in ('admin'::public.user_role,'super_admin'::public.user_role) and p.is_active
        and public.has_staff_permission_for_profile(p.id,'orders.manage')
      on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
    for v_money_group in select x.value->>'currency' as currency,(x.value->>'fx_rate')::numeric as fx_rate
      from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country
      group by x.value->>'currency',(x.value->>'fx_rate')::numeric order by 1,2 loop
      insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,notes,idempotency_key)
        select v_fulfillment_id,v_order_id,'supplier_cost','expected',sum((x.value->>'supplier_cost')::numeric*(x.value->>'quantity')::integer),
          v_money_group.currency,round(sum((x.value->>'supplier_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),v_money_group.fx_rate,
          'Expected supplier cost snapshot at checkout','expected:supplier:'||v_fulfillment_id::text||':'||md5(v_money_group.currency||':'||v_money_group.fx_rate::text)
        from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country
          and x.value->>'currency'=v_money_group.currency and (x.value->>'fx_rate')::numeric=v_money_group.fx_rate;
      insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,notes,idempotency_key)
        select v_fulfillment_id,v_order_id,'international_shipping','expected',sum((x.value->>'shipping_cost')::numeric*(x.value->>'quantity')::integer),
          v_money_group.currency,round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),v_money_group.fx_rate,
          'Expected international shipping snapshot at checkout','expected:shipping:'||v_fulfillment_id::text||':'||md5(v_money_group.currency||':'||v_money_group.fx_rate::text)
        from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country
          and x.value->>'currency'=v_money_group.currency and (x.value->>'fx_rate')::numeric=v_money_group.fx_rate;
    end loop;
    v_global_subtotal:=v_global_subtotal+v_supplier_total;
    v_global_tax:=v_global_tax+v_supplier_tax;
  end loop;
  update public.products p set stock_quantity=p.stock_quantity-g.qty,updated_at=now()
    from (select (x.value->>'product_id')::uuid as product_id,sum((x.value->>'quantity')::integer)::integer as qty from jsonb_array_elements(v_global_rows) x group by 1) g
    where p.id=g.product_id and p.catalog_scope='global' and p.stock_quantity>=g.qty;
  get diagnostics v_updated=row_count;
  if v_updated<>(select count(distinct (x.value->>'product_id')) from jsonb_array_elements(v_global_rows) x) then raise exception 'Global stock changed while placing the order'; end if;
  update public.product_variants pv set stock_quantity=pv.stock_quantity-g.qty
    from (select (x.value->>'variant_id')::uuid as variant_id,sum((x.value->>'quantity')::integer)::integer as qty
      from jsonb_array_elements(v_global_rows) x where x.value->>'variant_id' is not null group by 1) g
    where pv.id=g.variant_id and pv.stock_quantity>=g.qty;
  get diagnostics v_updated=row_count;
  if v_updated<>(select count(distinct (x.value->>'variant_id')) from jsonb_array_elements(v_global_rows) x where x.value->>'variant_id' is not null) then
    raise exception 'Global option stock changed while placing the order';
  end if;
  v_global_total:=v_global_subtotal+v_global_tax+v_global_delivery_total;
  if v_local_count>0 then
    update public.parent_orders set subtotal=subtotal+v_global_subtotal,tax_amount=tax_amount+v_global_tax,delivery_fee=delivery_fee+v_global_delivery_total,total_amount=total_amount+v_global_total where id=v_parent_id;
  else
    update public.parent_orders set subtotal=v_global_subtotal,tax_amount=v_global_tax,delivery_fee=v_global_delivery_total,total_amount=v_global_total where id=v_parent_id;
  end if;
  select po.total_amount into v_total from public.parent_orders po where po.id=v_parent_id;
  return query select v_parent_id,v_order_number,v_total;
end;
$function$
