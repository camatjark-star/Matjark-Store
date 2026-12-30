begin;

create or replace function public.update_global_product_supply_costs(
  p_product_id uuid,
  p_shipping_cost numeric,
  p_fx_rate numeric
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
  v_variant_sale numeric;
  v_variant_discount numeric;
  v_base_discount numeric;
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_product_id is null or p_shipping_cost is null or p_shipping_cost<0 or p_fx_rate is null or p_fx_rate<=0 then
    raise exception 'Invalid global product supply costs' using errcode='22023';
  end if;

  select * into v_source
    from public.global_product_sources
    where product_id=p_product_id
    for update;
  if not found then raise exception 'Global product source was not found' using errcode='P0002'; end if;

  select * into v_product
    from public.products
    where id=p_product_id and catalog_scope='global'
    for update;
  if not found then raise exception 'Global product was not found' using errcode='P0002'; end if;
  if jsonb_typeof(v_source.source_variants)<>'array' then
    raise exception 'Global product source variants are invalid' using errcode='22023';
  end if;

  v_base_landed:=round((v_source.supplier_cost+p_shipping_cost)*p_fx_rate+v_source.known_fees,2);
  v_base_discount:=coalesce(nullif(v_product.discount_price,0),v_product.price);
  if not v_source.allow_loss and (
    v_source.sale_price_snapshot<v_base_landed
    or v_product.price<v_base_landed
    or v_base_discount<v_base_landed
  ) then
    raise exception 'Supply cost exceeds sale price' using errcode='23514';
  end if;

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

    select v_product.price+coalesce(pv.price_delta,0),
      coalesce(nullif(v_product.discount_price,0),v_product.price)+coalesce(pv.price_delta,0)
      into v_variant_sale,v_variant_discount
      from public.product_variants pv
      where pv.product_id=p_product_id and pv.sort_order=v_ordinal-1
      order by pv.id
      limit 1;
    if not found then
      v_variant_sale:=v_product.price;
      v_variant_discount:=v_base_discount;
    end if;
    if not v_source.allow_loss and (v_variant_sale<v_landed or v_variant_discount<v_landed) then
      raise exception 'Supply cost exceeds a variant sale price' using errcode='23514';
    end if;

    v_variant_snapshot:=v_variant_snapshot||jsonb_build_object(
      'shipping',p_shipping_cost,
      'fx_rate',p_fx_rate,
      'landed_cost',v_landed,
      'sale_price',v_variant_sale,
      'shipping_cost_admin_override',true
    );
    v_source_variants:=v_source_variants||jsonb_build_array(
      jsonb_set(v_variant,'{source_cost_snapshot}',v_variant_snapshot,true)
    );
  end loop;

  update public.global_product_sources
    set international_shipping_cost=p_shipping_cost,
        fx_rate=p_fx_rate,
        landed_cost_snapshot=v_base_landed,
        source_variants=v_source_variants,
        pricing_rule_snapshot=pricing_rule_snapshot||jsonb_build_object(
          'last_supply_cost_edit',jsonb_build_object(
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
  ) values (
    p_product_id,v_source.supplier_currency,v_source.supplier_cost,p_shipping_cost,p_fx_rate,v_base_landed,v_product.price,
    case when v_base_landed>0 then greatest(0,round(((v_product.price-v_base_landed)/v_base_landed)*100,4)) else 0 end,
    jsonb_build_object('method','admin_supply_cost_edit','actor_id',v_actor)
  );

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_supply_costs_updated','product',p_product_id,
      jsonb_build_object(
        'previous_shipping_cost',v_source.international_shipping_cost,
        'shipping_cost',p_shipping_cost,
        'previous_fx_rate',v_source.fx_rate,
        'fx_rate',p_fx_rate,
        'landed_cost',v_base_landed
      ));
  return true;
end;
$$;

revoke all on function public.update_global_product_supply_costs(uuid,numeric,numeric) from public,anon;
grant execute on function public.update_global_product_supply_costs(uuid,numeric,numeric) to authenticated;

commit;
