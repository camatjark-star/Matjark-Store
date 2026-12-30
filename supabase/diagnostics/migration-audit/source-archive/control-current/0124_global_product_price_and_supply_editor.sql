begin;

create or replace function public.update_global_product_pricing_and_supply_costs(
  p_product_id uuid,
  p_shipping_cost numeric,
  p_fx_rate numeric,
  p_profit_percent numeric,
  p_sale_price numeric,
  p_price_mode text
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
  v_supplier_cost numeric;
  v_known_fees numeric;
  v_landed numeric;
  v_base_landed numeric;
  v_current_sale numeric;
  v_discount_gap numeric;
  v_base_sale numeric;
  v_base_margin numeric;
  v_requested_margin numeric;
  v_variant_sale numeric;
  v_variant_margin numeric;
  v_variant_delta numeric;
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_product_id is null or p_shipping_cost is null or p_shipping_cost<0
    or p_fx_rate is null or p_fx_rate<=0 or p_profit_percent is null
    or p_profit_percent<=-100 or p_profit_percent>9999.9999
    or p_sale_price is null or p_sale_price<=0 or p_price_mode is null
    or p_price_mode not in ('margin','sale_price') then
    raise exception 'Invalid global product pricing or supply costs' using errcode='22023';
  end if;

  select * into v_source from public.global_product_sources
    where product_id=p_product_id for update;
  if not found then raise exception 'Global product source was not found' using errcode='P0002'; end if;
  select * into v_product from public.products
    where id=p_product_id and catalog_scope='global' for update;
  if not found then raise exception 'Global product was not found' using errcode='P0002'; end if;
  if jsonb_typeof(v_source.source_variants)<>'array' then
    raise exception 'Global product source variants are invalid' using errcode='22023';
  end if;

  v_base_landed:=round((v_source.supplier_cost+p_shipping_cost)*p_fx_rate+v_source.known_fees,2);
  v_current_sale:=case
    when v_product.discount_price is not null and v_product.discount_price>0 and v_product.discount_price<v_product.price
      then v_product.discount_price
    else v_product.price
  end;
  v_discount_gap:=case
    when v_product.discount_price is not null and v_product.discount_price>0 and v_product.discount_price<v_product.price
      then v_product.price-v_product.discount_price
    else 0
  end;

  if p_price_mode='margin' then
    v_requested_margin:=p_profit_percent;
    v_base_sale:=case when v_base_landed=0 then v_current_sale
      else round(v_base_landed*(1+v_requested_margin/100),2) end;
  else
    v_base_sale:=round(p_sale_price,2);
    v_requested_margin:=case when v_base_landed>0
      then round(((v_base_sale-v_base_landed)/v_base_landed)*100,4)
      else 0 end;
  end if;
  if v_base_sale<=0 then raise exception 'Sale price must be positive' using errcode='22023'; end if;
  if not v_source.allow_loss and v_base_sale<v_base_landed then
    raise exception 'Sale price is below landed cost without loss approval' using errcode='23514';
  end if;
  v_base_margin:=case when v_base_landed>0
    then round(((v_base_sale-v_base_landed)/v_base_landed)*100,4)
    else v_requested_margin end;

  for v_variant_row in
    select value,ordinality::integer as ordinal
    from jsonb_array_elements(v_source.source_variants) with ordinality
    order by ordinality
  loop
    v_variant:=v_variant_row.value;
    v_ordinal:=v_variant_row.ordinal;
    if jsonb_typeof(v_variant)<>'object' then
      raise exception 'Global product variant snapshot is invalid' using errcode='22023';
    end if;
    v_variant_snapshot:=case
      when jsonb_typeof(v_variant->'source_cost_snapshot')='object' then v_variant->'source_cost_snapshot'
      else '{}'::jsonb
    end;
    v_supplier_cost:=coalesce(nullif(v_variant_snapshot->>'supplier_cost','')::numeric,v_source.supplier_cost);
    v_known_fees:=coalesce(nullif(v_variant_snapshot->>'known_fees','')::numeric,v_source.known_fees);
    if v_supplier_cost<0 or v_known_fees<0 then
      raise exception 'Global product variant source costs are invalid' using errcode='22023';
    end if;
    v_landed:=round((v_supplier_cost+p_shipping_cost)*p_fx_rate+v_known_fees,2);

    select coalesce(price_delta,0) into v_variant_delta
      from public.product_variants
      where product_id=p_product_id and sort_order=v_ordinal-1
      order by id limit 1;
    if not found then v_variant_delta:=0; end if;

    if p_price_mode='margin' and v_landed>0 then
      v_variant_sale:=round(v_landed*(1+v_requested_margin/100),2);
    else
      v_variant_sale:=round(v_base_sale+v_variant_delta,2);
    end if;
    if v_variant_sale<=0 then raise exception 'Variant sale price must be positive' using errcode='22023'; end if;
    if not v_source.allow_loss and v_variant_sale<v_landed then
      raise exception 'Variant sale price is below landed cost without loss approval' using errcode='23514';
    end if;
    v_variant_margin:=case when v_landed>0
      then round(((v_variant_sale-v_landed)/v_landed)*100,4)
      else v_base_margin end;
    v_variant_delta:=v_variant_sale-v_base_sale;

    update public.product_variants
      set price_delta=v_variant_delta
      where product_id=p_product_id and sort_order=v_ordinal-1;

    v_variant_snapshot:=v_variant_snapshot||jsonb_build_object(
      'shipping',p_shipping_cost,
      'fx_rate',p_fx_rate,
      'landed_cost',v_landed,
      'sale_price',v_variant_sale,
      'profit_percent',v_variant_margin,
      'shipping_cost_admin_override',true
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
    set international_shipping_cost=p_shipping_cost,
        fx_rate=p_fx_rate,
        landed_cost_snapshot=v_base_landed,
        sale_price_snapshot=v_base_sale,
        margin_percent=greatest(v_base_margin,0),
        source_variants=v_source_variants,
        pricing_rule_snapshot=pricing_rule_snapshot||jsonb_build_object(
          'method',case when p_price_mode='margin' then 'percentage' else 'manual' end,
          'last_admin_pricing_edit',jsonb_build_object(
            'price_mode',p_price_mode,
            'profit_percent',v_base_margin,
            'sale_price',v_base_sale,
            'shipping_cost',p_shipping_cost,
            'fx_rate',p_fx_rate,
            'edited_at',now(),
            'edited_by',v_actor
          )
        ),
        updated_at=now()
    where product_id=p_product_id;

  update public.global_product_variants
    set supplier_shipping=p_shipping_cost,updated_at=now()
    where product_id=p_product_id;

  insert into public.global_product_prices(
    product_id,currency,supplier_cost,shipping_cost,fx_rate,landed_cost_egp,sale_price_egp,margin_percent,pricing_snapshot
  ) values(
    p_product_id,v_source.supplier_currency,v_source.supplier_cost,p_shipping_cost,p_fx_rate,v_base_landed,v_base_sale,
    greatest(v_base_margin,0),
    jsonb_build_object('method',case when p_price_mode='margin' then 'percentage' else 'manual' end,
      'profit_percent',v_base_margin,'actor_id',v_actor)
  );

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_pricing_and_supply_costs_updated','product',p_product_id,
      jsonb_build_object(
        'previous_shipping_cost',v_source.international_shipping_cost,
        'shipping_cost',p_shipping_cost,
        'previous_fx_rate',v_source.fx_rate,
        'fx_rate',p_fx_rate,
        'previous_sale_price',v_current_sale,
        'sale_price',v_base_sale,
        'profit_percent',v_base_margin,
        'price_mode',p_price_mode,
        'landed_cost',v_base_landed
      ));
  return true;
end;
$$;

revoke all on function public.update_global_product_pricing_and_supply_costs(uuid,numeric,numeric,numeric,numeric,text) from public,anon;
grant execute on function public.update_global_product_pricing_and_supply_costs(uuid,numeric,numeric,numeric,numeric,text) to authenticated;

notify pgrst,'reload schema';
commit;
