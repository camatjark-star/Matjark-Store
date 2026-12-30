begin;

create or replace function public.sync_global_supplier_prices(
  p_product_id uuid,
  p_supplier_cost numeric,
  p_variant_supplier_costs jsonb
)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
  v_actor uuid:=auth.uid();
  v_source public.global_product_sources%rowtype;
  v_product public.products%rowtype;
  v_variant_row record;
  v_variant jsonb;
  v_variant_snapshot jsonb;
  v_source_variants jsonb:='[]'::jsonb;
  v_ordinal integer;
  v_variant_cost numeric;
  v_variant_id text;
  v_landed numeric;
  v_base_landed numeric;
  v_margin numeric;
  v_variant_sale numeric;
  v_variant_delta numeric;
  v_base_sale numeric;
  v_discount_gap numeric;
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_product_id is null or p_supplier_cost is null or p_supplier_cost<0
    or jsonb_typeof(p_variant_supplier_costs) is distinct from 'array'
    or jsonb_array_length(p_variant_supplier_costs)>100
    or exists (
      select 1 from jsonb_array_elements(p_variant_supplier_costs) row(value)
      where jsonb_typeof(row.value)<> 'object'
        or coalesce(row.value->>'external_variant_id','')=''
        or coalesce((row.value->>'supplier_cost')::numeric,-1)<0
    ) then
    raise exception 'Invalid supplier price sync input' using errcode='22023';
  end if;

  select * into v_source from public.global_product_sources
    where product_id=p_product_id for update;
  if not found then raise exception 'Global product source was not found' using errcode='P0002'; end if;
  select * into v_product from public.products
    where id=p_product_id and catalog_scope='global' for update;
  if not found then raise exception 'Global product was not found' using errcode='P0002'; end if;
  if jsonb_typeof(v_source.source_variants) is distinct from 'array' then
    raise exception 'Global product source variants are invalid' using errcode='22023';
  end if;

  v_base_landed:=round((p_supplier_cost+v_source.international_shipping_cost)*v_source.fx_rate+v_source.known_fees,2);
  v_discount_gap:=case
    when v_product.discount_price is not null and v_product.discount_price>0 and v_product.discount_price<v_product.price
      then v_product.price-v_product.discount_price
    else 0
  end;
  v_base_sale:=case
    when v_product.discount_price is not null and v_product.discount_price>0 and v_product.discount_price<v_product.price
      then v_product.discount_price
    else v_product.price
  end;
  v_margin:=case
    when v_source.margin_percent>0 then v_source.margin_percent
    when v_source.landed_cost_snapshot>0
      then round(((v_base_sale-v_source.landed_cost_snapshot)/v_source.landed_cost_snapshot)*100,4)
    else 0
  end;
  v_base_sale:=round(v_base_landed*(1+greatest(v_margin,0)/100),2);
  if v_base_sale<=0 then raise exception 'Synced sale price must be positive' using errcode='22023'; end if;
  if not v_source.allow_loss and v_base_sale<v_base_landed then
    raise exception 'Synced sale price is below landed cost' using errcode='23514';
  end if;

  for v_variant_row in
    select value,ordinality::integer as ordinal
    from jsonb_array_elements(v_source.source_variants) with ordinality
    order by ordinality
  loop
    v_variant:=v_variant_row.value;
    v_ordinal:=v_variant_row.ordinal;
    v_variant_id:=coalesce(v_variant->>'source_variant_id','');
    v_variant_snapshot:=case
      when jsonb_typeof(v_variant->'source_cost_snapshot')='object' then v_variant->'source_cost_snapshot'
      else '{}'::jsonb
    end;
    select coalesce((cost.value->>'supplier_cost')::numeric,-1)
      into v_variant_cost
      from jsonb_array_elements(p_variant_supplier_costs) cost(value)
      where cost.value->>'external_variant_id'=v_variant_id
      limit 1;
    if v_variant_cost<0 then
      v_variant_cost:=coalesce(nullif(v_variant_snapshot->>'supplier_cost','')::numeric,p_supplier_cost);
    end if;
    v_landed:=round((v_variant_cost+v_source.international_shipping_cost)*v_source.fx_rate+
      coalesce(nullif(v_variant_snapshot->>'known_fees','')::numeric,v_source.known_fees),2);
    v_variant_sale:=round(v_landed*(1+greatest(v_margin,0)/100),2);
    if not v_source.allow_loss and v_variant_sale<v_landed then
      raise exception 'Synced variant sale price is below landed cost' using errcode='23514';
    end if;
    select coalesce(price_delta,0) into v_variant_delta
      from public.product_variants
      where product_id=p_product_id and sort_order=v_ordinal-1
      order by id limit 1;
    v_variant_delta:=v_variant_sale-v_base_sale;

    update public.product_variants
      set price_delta=v_variant_delta
      where product_id=p_product_id and sort_order=v_ordinal-1;
    update public.global_product_variants
      set supplier_currency=v_source.supplier_currency,
          supplier_price=v_variant_cost,
          supplier_shipping=v_source.international_shipping_cost,
          updated_at=now()
      where product_id=p_product_id and external_variant_id=v_variant_id;

    v_variant_snapshot:=v_variant_snapshot||jsonb_build_object(
      'supplier_cost',v_variant_cost,
      'landed_cost',v_landed,
      'sale_price',v_variant_sale,
      'profit_percent',greatest(v_margin,0),
      'shipping',v_source.international_shipping_cost,
      'fx_rate',v_source.fx_rate,
      'supplier_price_synced',true,
      'supplier_price_synced_at',now()
    );
    v_source_variants:=v_source_variants||jsonb_build_array(
      jsonb_set(v_variant,'{source_cost_snapshot}',v_variant_snapshot,true)
    );
  end loop;

  update public.products
    set price=v_base_sale+v_discount_gap,
        discount_price=case when v_discount_gap>0 then v_base_sale else null end,
        updated_at=now()
    where id=p_product_id;

  update public.global_product_sources
    set supplier_cost=p_supplier_cost,
        landed_cost_snapshot=v_base_landed,
        sale_price_snapshot=v_base_sale,
        margin_percent=greatest(v_margin,0),
        source_variants=v_source_variants,
        synced_stock=coalesce((
          select sum(greatest(pv.stock_quantity,0))
          from public.product_variants pv
          where pv.product_id=p_product_id
        ),v_source.synced_stock),
        last_synced_at=now(),
        updated_at=now()
    where product_id=p_product_id;

  insert into public.global_product_prices(
    product_id,currency,supplier_cost,shipping_cost,fx_rate,landed_cost_egp,
    sale_price_egp,margin_percent,pricing_snapshot
  ) values(
    p_product_id,v_source.supplier_currency,p_supplier_cost,v_source.international_shipping_cost,
    v_source.fx_rate,v_base_landed,v_base_sale,greatest(v_margin,0),
    jsonb_build_object('method','supplier_sync','margin_percent',greatest(v_margin,0),'actor_id',v_actor)
  );

  insert into public.global_product_sync_logs(
    provider_id,product_id,external_product_id,sync_type,status,completed_at,
    response_metadata,idempotency_key,created_by
  ) values(
    v_source.provider_id,p_product_id,v_source.external_product_id,'price_sync','completed',now(),
    jsonb_build_object('supplier_cost',p_supplier_cost,'landed_cost',v_base_landed,
      'sale_price',v_base_sale,'margin_percent',greatest(v_margin,0)),
    'supplier-price-sync:'||p_product_id::text||':'||replace(now()::text,' ','T'),v_actor
  );

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_supplier_price_synced','product',p_product_id,
      jsonb_build_object(
        'previous_supplier_cost',v_source.supplier_cost,
        'supplier_cost',p_supplier_cost,
        'previous_sale_price',v_source.sale_price_snapshot,
        'sale_price',v_base_sale,
        'margin_percent',greatest(v_margin,0),
        'landed_cost',v_base_landed
      ));
  return true;
end;
$$;

revoke all on function public.sync_global_supplier_prices(uuid,numeric,jsonb) from public,anon;
grant execute on function public.sync_global_supplier_prices(uuid,numeric,jsonb) to authenticated;

notify pgrst,'reload schema';
commit;
