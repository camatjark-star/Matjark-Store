begin;

-- Hold configured warehouse rows through atomic checkout, then decrement their
-- available quantity alongside the existing sellable-stock decrement.
do $$
declare v_definition text; v_updated text;
begin
  v_definition:=pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure);
  v_updated:=replace(v_definition,
    '  perform public.assert_global_cart_moq(v_customer);',
    '  perform public.assert_global_cart_moq(v_customer);'||E'\n'||
    '  perform wi.id from public.global_warehouse_inventory wi'||E'\n'||
    '    join public.global_product_sources source on source.warehouse_id=wi.warehouse_id and source.product_id=wi.product_id'||E'\n'||
    '    join public.cart_items cart_item on cart_item.product_id=source.product_id and cart_item.variant_id is not distinct from wi.variant_id'||E'\n'||
    '    join public.carts cart on cart.id=cart_item.cart_id and cart.user_id=v_customer'||E'\n'||
    '    order by wi.id for update of wi;');
  if v_updated=v_definition then raise exception 'Warehouse checkout inventory lock could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    '  update public.products p set stock_quantity=p.stock_quantity-g.qty,updated_at=now()',
    '  update public.global_warehouse_inventory wi set on_hand=wi.on_hand-g.qty,updated_at=now()'||E'\n'||
    '    from ('||E'\n'||
    '      select source.warehouse_id,(x.value->>''product_id'')::uuid as product_id,'||E'\n'||
    '        nullif(x.value->>''variant_id'','''')::uuid as variant_id,sum((x.value->>''quantity'')::integer)::integer as qty'||E'\n'||
    '      from jsonb_array_elements(v_global_rows) x'||E'\n'||
    '      join public.global_product_sources source on source.product_id=(x.value->>''product_id'')::uuid'||E'\n'||
    '      where source.warehouse_id is not null group by source.warehouse_id,(x.value->>''product_id'')::uuid,nullif(x.value->>''variant_id'','''')::uuid'||E'\n'||
    '    ) g where wi.warehouse_id=g.warehouse_id and wi.product_id=g.product_id and wi.variant_id is not distinct from g.variant_id'||E'\n'||
    '      and wi.on_hand-wi.reserved>=g.qty;'||E'\n'||
    '  get diagnostics v_updated=row_count;'||E'\n'||
    '  if v_updated<>(select count(*) from (select source.warehouse_id,x.value->>''product_id'',x.value->>''variant_id'' from jsonb_array_elements(v_global_rows) x'||E'\n'||
    '      join public.global_product_sources source on source.product_id=(x.value->>''product_id'')::uuid where source.warehouse_id is not null'||E'\n'||
    '      group by source.warehouse_id,x.value->>''product_id'',x.value->>''variant_id'') expected) then raise exception ''Global warehouse stock changed while placing the order''; end if;'||E'\n'||
    '  insert into public.global_warehouse_movements(warehouse_id,product_id,variant_id,movement_type,delta_on_hand,reference,note,idempotency_key)'||E'\n'||
    '    select source.warehouse_id,(x.value->>''product_id'')::uuid,nullif(x.value->>''variant_id'','''')::uuid,''dispatch'',-sum((x.value->>''quantity'')::integer),v_order_id::text,''Consumed by checkout'','||E'\n'||
    '      ''checkout-warehouse:''||v_order_id::text||'':''||source.warehouse_id::text||'':''||(x.value->>''product_id'')||'':''||coalesce(x.value->>''variant_id'',''base'')'||E'\n'||
    '    from jsonb_array_elements(v_global_rows) x join public.global_product_sources source on source.product_id=(x.value->>''product_id'')::uuid'||E'\n'||
    '    where source.warehouse_id is not null'||E'\n'||
    '    group by source.warehouse_id,(x.value->>''product_id'')::uuid,nullif(x.value->>''variant_id'','''')::uuid;'||E'\n'||
    '  update public.products p set stock_quantity=p.stock_quantity-g.qty,updated_at=now()');
  if v_updated=v_definition then raise exception 'Warehouse checkout inventory decrement could not be installed'; end if;
  execute v_updated;
end;
$$;

create or replace function public.cleanup_cancelled_global_order()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_fulfillment_id uuid; v_move record;
begin
  if old.status is distinct from new.status and new.status='cancelled' and old.fulfillment_type='global' then
    update public.products p set stock_quantity=p.stock_quantity+items.quantity,updated_at=now()
      from (select product_id,sum(quantity)::integer as quantity from public.order_items where order_id=new.id group by product_id) items
      where p.id=items.product_id and p.catalog_scope='global';
    update public.product_variants pv set stock_quantity=pv.stock_quantity+items.quantity
      from (select variant_id,sum(quantity)::integer as quantity from public.order_items where order_id=new.id and variant_id is not null group by variant_id) items
      where pv.id=items.variant_id;
    for v_move in select movement.* from public.global_warehouse_movements movement
      where movement.movement_type='dispatch' and movement.reference=new.id::text and movement.delta_on_hand<0
        and not exists(select 1 from public.global_warehouse_movements reversal where reversal.idempotency_key='cancel-warehouse:'||movement.id::text)
      for update
    loop
      update public.global_warehouse_inventory set on_hand=on_hand- v_move.delta_on_hand,updated_at=now()
        where warehouse_id=v_move.warehouse_id and product_id=v_move.product_id and variant_id is not distinct from v_move.variant_id;
      insert into public.global_warehouse_movements(warehouse_id,product_id,variant_id,movement_type,delta_on_hand,
        reference,note,idempotency_key,actor_id)
      values(v_move.warehouse_id,v_move.product_id,v_move.variant_id,'receipt',-v_move.delta_on_hand,new.id::text,
        'Restored after cancelled customer order','cancel-warehouse:'||v_move.id::text,auth.uid());
    end loop;
    insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,
      reference,notes,idempotency_key,actor_id)
    select entry.fulfillment_id,entry.order_id,'reversal','reversed',-entry.amount,entry.currency,-entry.base_amount,entry.fx_rate,
      entry.id::text,'Append-only reversal of expected entry after customer order cancellation',
      'cancel-reversal:'||entry.id::text,auth.uid()
    from public.global_financial_entries entry
    where entry.order_id=new.id and entry.entry_state='expected'
      and not exists(select 1 from public.global_financial_entries reversal where reversal.idempotency_key='cancel-reversal:'||entry.id::text);
    update public.global_fulfillments set status='cancelled',updated_at=now() where order_id=new.id and status='awaiting_purchase'
      returning id into v_fulfillment_id;
    update public.parent_orders po set subtotal=greatest(0,po.subtotal-old.subtotal),tax_amount=greatest(0,po.tax_amount-old.tax_amount),
      delivery_fee=greatest(0,po.delivery_fee-old.delivery_fee),discount_amount=greatest(0,po.discount_amount-old.discount_amount),
      total_amount=greatest(0,po.total_amount-old.total_amount),
      status=case when not exists(select 1 from public.orders sibling where sibling.parent_order_id=po.id and sibling.status<>'cancelled') then 'cancelled' else po.status end
      where po.id=new.parent_order_id;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'global_supplier_order_cancelled','global_fulfillment',v_fulfillment_id,
        jsonb_build_object('order_id',new.id,'payment_status',new.payment_status,'customer_refund_required',new.payment_status='paid'));
  end if;
  return new;
end;
$$;
revoke all on function public.cleanup_cancelled_global_order() from public,anon,authenticated;

create or replace function public.get_global_checkout_payment_preview()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_customer uuid:=auth.uid(); v_rate numeric(5,2); v_percent numeric(5,2);
  v_items numeric(14,2); v_tax numeric(14,2); v_shipping numeric(14,2); v_has_global boolean;
begin
  if v_customer is null or not public.is_active_account() then raise exception 'Authentication required' using errcode='42501'; end if;
  select coalesce((select (value#>>'{}')::numeric from public.app_settings where key='global_shipping.customer_charge_rate_percent'),100),
    coalesce((select (value#>>'{}')::numeric from public.app_settings where key='global_shipping.cod_deposit_percent'),50)
    into v_rate,v_percent;
  if v_rate<0 or v_rate>100 or v_percent<0 or v_percent>100 then raise exception 'Global checkout policy is invalid' using errcode='23514'; end if;
  with lines as (
    select ci.quantity,p.id as product_id,ci.variant_id,p.price,p.discount_price,p.tax_rate,coalesce(pv.price_delta,0) as price_delta,
      coalesce(nullif(vsource.value->'source_cost_snapshot'->>'shipping','')::numeric,s.international_shipping_cost) as shipping_cost,
      coalesce(nullif(vsource.value->'source_cost_snapshot'->>'fx_rate','')::numeric,s.fx_rate) as fx_rate,
      upper(coalesce(nullif(vsource.value->'source_cost_snapshot'->>'warehouse_country',''),nullif(sup.source_country,''),'ZZ')) as origin_country
    from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    join public.global_product_sources s on s.product_id=p.id join public.global_dropship_suppliers sup on sup.id=s.supplier_id
    left join public.product_variants pv on pv.id=ci.variant_id and pv.product_id=p.id
    left join lateral (select item.value from jsonb_array_elements(s.source_variants) with ordinality item(value,ordinality)
      where pv.id is not null and item.ordinality=pv.sort_order+1 limit 1) vsource on true
    where c.user_id=v_customer and p.catalog_scope='global'
  ), origin_shipping as (
    select origin_country,round(sum(shipping_cost*fx_rate*quantity),2) as amount,
      jsonb_agg(jsonb_build_object('origin_country',origin_country,'product_id',product_id::text,
        'variant_id',coalesce(variant_id::text,''),'quantity',quantity) order by product_id::text,coalesce(variant_id::text,'')) as rows
    from lines group by origin_country
  )
  select exists(select 1 from lines),
    coalesce((select round(sum((case when discount_price is not null and discount_price<price then discount_price else price end+price_delta)*quantity),2) from lines),0),
    coalesce((select round(sum(round((case when discount_price is not null and discount_price<price then discount_price else price end+price_delta)*quantity*tax_rate/100,2)),2) from lines),0),
    coalesce((select round(sum(coalesce((select quote.total_cost_egp
      from public.find_global_shipping_quote_for_items(shipping.rows,shipping.origin_country,'EG') quote),
      public.calculate_global_customer_shipping_fee(shipping.amount,v_rate))),2) from origin_shipping shipping),0)
  into v_has_global,v_items,v_tax,v_shipping;
  return jsonb_build_object('has_global_items',v_has_global,'product_amount_egp',v_items,'tax_amount_egp',v_tax,'international_shipping_egp',v_shipping,
    'cod_deposit_percent',v_percent,'cod_deposit_egp',round(v_shipping*v_percent/100,2),
    'cod_due_at_delivery_egp',round(v_items+v_tax+v_shipping-round(v_shipping*v_percent/100,2),2),
    'prepaid_due_now_egp',round(v_items+v_tax+v_shipping,2));
end;
$$;
revoke all on function public.get_global_checkout_payment_preview() from public,anon;
grant execute on function public.get_global_checkout_payment_preview() to authenticated;

notify pgrst,'reload schema';
commit;
