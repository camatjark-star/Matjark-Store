begin;

alter table public.global_fulfillments
  add column if not exists warehouse_id uuid references public.global_warehouses(id) on delete restrict;
create index if not exists global_fulfillments_warehouse_status_idx
  on public.global_fulfillments(warehouse_id,status,created_at desc) where warehouse_id is not null;

-- Resolve the warehouse before provider-level MOQ rules and reject stock bound
-- to a warehouse that has since been disabled.
do $$
declare v_definition text; v_updated text;
begin
  v_definition:=pg_get_functiondef('public.upsert_global_moq_rule(text,text,uuid,integer,numeric,boolean)'::regprocedure);
  v_updated:=replace(v_definition,
    $old$  if p_scope in ('supplier','warehouse','category','product','variant') and p_target_id is null then raise exception 'MOQ target is required' using errcode='22023'; end if;$old$,
    $new$  if p_scope in ('supplier','warehouse','category','product','variant') and p_target_id is null then raise exception 'MOQ target is required' using errcode='22023'; end if;
  if p_scope='supplier' and not exists(select 1 from public.global_dropship_suppliers where id=p_target_id) then raise exception 'Global supplier was not found' using errcode='P0002'; end if;
  if p_scope='warehouse' and not exists(select 1 from public.global_warehouses where id=p_target_id) then raise exception 'Global warehouse was not found' using errcode='P0002'; end if;
  if p_scope='category' and not exists(select 1 from public.categories where id=p_target_id) then raise exception 'Category was not found' using errcode='P0002'; end if;
  if p_scope='product' and not exists(select 1 from public.products where id=p_target_id and catalog_scope='global') then raise exception 'Global product was not found' using errcode='P0002'; end if;
  if p_scope='variant' and not exists(select 1 from public.product_variants pv join public.products p on p.id=pv.product_id where pv.id=p_target_id and p.catalog_scope='global') then raise exception 'Global product option was not found' using errcode='P0002'; end if;$new$);
  if v_updated=v_definition then raise exception 'MOQ target validation could not be installed'; end if;
  execute v_updated;

  v_definition:=pg_get_functiondef('public.assert_global_cart_moq(uuid)'::regprocedure);
  v_updated:=regexp_replace(v_definition,
    $pattern$when[[:space:]]+'provider'[[:space:]]+then[[:space:]]+4[[:space:]]+when[[:space:]]+'warehouse'[[:space:]]+then[[:space:]]+5$pattern$,
    $replacement$when 'warehouse' then 4 when 'provider' then 5$replacement$,'g');
  if v_updated=v_definition then raise exception 'Checkout MOQ precedence could not be updated'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$and (wi.id is null or wi.on_hand-wi.reserved<ci.quantity)$old$,
    $new$and (not exists(select 1 from public.global_warehouses w where w.id=s.warehouse_id and w.is_active)
        or wi.id is null or wi.on_hand-wi.reserved<ci.quantity)$new$);
  if v_updated=v_definition then raise exception 'Inactive warehouse checkout guard could not be installed'; end if;
  execute v_updated;
end;
$$;

-- Carry the assigned warehouse through the atomic checkout snapshot and create
-- distinct child orders, fulfillments, and cost entries per supplier/origin/warehouse.
do $$
declare v_definition text; v_updated text;
begin
  v_definition:=pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure);
  v_updated:=replace(v_definition,
    $old$'provider_id',s.provider_id,'currency',s.supplier_currency,$old$,
    $new$'provider_id',s.provider_id,'warehouse_id',s.warehouse_id,'currency',s.supplier_currency,$new$);
  if v_updated=v_definition then raise exception 'Warehouse checkout snapshot could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$min(x.value->>'provider_id') as provider_id,x.value->>'origin_country' as origin_country$old$,
    $new$min(x.value->>'provider_id') as provider_id,x.value->>'origin_country' as origin_country,
        nullif(x.value->>'warehouse_id','')::uuid as warehouse_id$new$);
  if v_updated=v_definition then raise exception 'Warehouse checkout grouping target could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$group by (x.value->>'supplier_id')::uuid,x.value->>'origin_country' order by 1,2 loop$old$,
    $new$group by (x.value->>'supplier_id')::uuid,x.value->>'origin_country',nullif(x.value->>'warehouse_id','')::uuid order by 1,2,3 loop$new$);
  if v_updated=v_definition then raise exception 'Warehouse checkout grouping could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country$old$,
    $new$where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country
        and nullif(x.value->>'warehouse_id','')::uuid is not distinct from v_group.warehouse_id$new$);
  if v_updated=v_definition then raise exception 'Warehouse checkout totals could not be scoped'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$where (value->>'supplier_id')::uuid=v_group.supplier_id and value->>'origin_country'=v_group.origin_country loop$old$,
    $new$where (value->>'supplier_id')::uuid=v_group.supplier_id and value->>'origin_country'=v_group.origin_country
        and nullif(value->>'warehouse_id','')::uuid is not distinct from v_group.warehouse_id loop$new$);
  if v_updated=v_definition then raise exception 'Warehouse order item grouping could not be installed'; end if;

  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$select max(x.value->>'supplier_id') into v_last_supplier$old$,
    $new$select max(x.value->>'supplier_id'||':'||coalesce(x.value->>'warehouse_id','')) into v_last_supplier$new$);
  if v_updated=v_definition then raise exception 'Warehouse shipping allocation boundary could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$if v_origin_shipping_egp<=0 then
      v_supplier_delivery_fee:=0;$old$,
    $new$if v_origin_shipping_egp<=0 then
      select coalesce(sum((x.value->>'unit_price')::numeric*(x.value->>'quantity')::integer),0)
        into v_supplier_shipping_egp from jsonb_array_elements(v_global_rows) x
        where (x.value->>'supplier_id')::uuid=v_group.supplier_id and x.value->>'origin_country'=v_group.origin_country
          and nullif(x.value->>'warehouse_id','')::uuid is not distinct from v_group.warehouse_id;
      select coalesce(sum((x.value->>'unit_price')::numeric*(x.value->>'quantity')::integer),0)
        into v_origin_shipping_egp from jsonb_array_elements(v_global_rows) x where x.value->>'origin_country'=v_group.origin_country;
    end if;
    if v_origin_shipping_egp<=0 then
      v_supplier_delivery_fee:=0;$new$);
  if v_updated=v_definition then raise exception 'Zero-freight quote allocation fallback could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$elsif v_group.supplier_id::text=v_last_supplier then$old$,
    $new$elsif v_group.supplier_id::text||':'||coalesce(v_group.warehouse_id::text,'')=v_last_supplier then$new$);
  if v_updated=v_definition then raise exception 'Warehouse residual allocation could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$select x.value->>'supplier_id' as supplier_id,
            sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer) as shipping_egp
          from jsonb_array_elements(v_global_rows) x
          where x.value->>'origin_country'=v_group.origin_country
          group by x.value->>'supplier_id'$old$,
    $new$select x.value->>'supplier_id' as supplier_id,x.value->>'warehouse_id' as warehouse_id,
            sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer) as shipping_egp
          from jsonb_array_elements(v_global_rows) x
          where x.value->>'origin_country'=v_group.origin_country
          group by x.value->>'supplier_id',x.value->>'warehouse_id'$new$);
  if v_updated=v_definition then raise exception 'Warehouse shipping allocation groups could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$where supplier_group.supplier_id<>v_group.supplier_id::text;$old$,
    $new$where supplier_group.supplier_id||':'||coalesce(supplier_group.warehouse_id,'')<>
          v_group.supplier_id::text||':'||coalesce(v_group.warehouse_id::text,'');$new$);
  if v_updated=v_definition then raise exception 'Warehouse shipping allocation residual could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$insert into public.global_fulfillments(order_id,supplier_id,provider_id,origin_country_snapshot,status,idempotency_key,items_snapshot,product_cost_snapshot,shipping_cost_snapshot,currency_snapshot,fx_rate_snapshot,expected_delivery_from,expected_delivery_to)$old$,
    $new$insert into public.global_fulfillments(order_id,supplier_id,provider_id,origin_country_snapshot,warehouse_id,status,idempotency_key,items_snapshot,product_cost_snapshot,shipping_cost_snapshot,currency_snapshot,fx_rate_snapshot,expected_delivery_from,expected_delivery_to)$new$);
  if v_updated=v_definition then raise exception 'Fulfillment warehouse column could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$select v_order_id,v_group.supplier_id,v_group.provider_id,v_group.origin_country,'awaiting_purchase','global-fulfillment:'||v_order_id::text||':'||v_group.supplier_id::text||':'||v_group.origin_country,$old$,
    $new$select v_order_id,v_group.supplier_id,v_group.provider_id,v_group.origin_country,v_group.warehouse_id,'awaiting_purchase','global-fulfillment:'||v_order_id::text||':'||v_group.supplier_id::text||':'||v_group.origin_country||':'||coalesce(v_group.warehouse_id::text,'none'),$new$);
  if v_updated=v_definition then raise exception 'Fulfillment warehouse snapshot values could not be installed'; end if;
  execute v_updated;
end;
$$;

notify pgrst,'reload schema';
commit;
