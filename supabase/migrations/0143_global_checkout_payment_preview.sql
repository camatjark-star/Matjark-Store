begin;

create or replace function public.get_global_checkout_payment_preview()
returns jsonb
language plpgsql
stable
security definer
set search_path=''
as $$
declare
  v_customer uuid:=auth.uid();
  v_shipping_rate numeric(5,2);
  v_deposit_percent numeric(5,2);
  v_cart_global_count integer;
  v_priced_global_count integer;
  v_product_amount numeric(14,2);
  v_tax_amount numeric(14,2);
  v_international_shipping numeric(14,2);
begin
  if v_customer is null or not public.is_active_account() then
    raise exception 'Authentication required' using errcode='42501';
  end if;

  select
    coalesce((select (setting.value #>> '{}')::numeric
      from public.app_settings setting
      where setting.key='global_shipping.customer_charge_rate_percent'),70),
    coalesce((select (setting.value #>> '{}')::numeric
      from public.app_settings setting
      where setting.key='global_shipping.cod_deposit.rate_percent'),50)
  into v_shipping_rate,v_deposit_percent;

  if v_shipping_rate<0 or v_shipping_rate>100
    or v_deposit_percent<0 or v_deposit_percent>100 then
    raise exception 'Global checkout policy is invalid' using errcode='23514';
  end if;

  select count(*)::integer into v_cart_global_count
  from public.cart_items item
  join public.carts cart on cart.id=item.cart_id
  join public.products product on product.id=item.product_id
  where cart.user_id=v_customer and product.catalog_scope='global';

  with lines as (
    select
      item.quantity,
      product.id as product_id,
      item.variant_id,
      product.price,
      product.discount_price,
      product.tax_rate,
      coalesce(variant.price_delta,0) as price_delta,
      coalesce(nullif(variant_source.cost_snapshot->>'shipping','')::numeric,source.international_shipping_cost) as shipping_cost,
      coalesce(nullif(variant_source.cost_snapshot->>'fx_rate','')::numeric,source.fx_rate) as fx_rate,
      case
        when upper(coalesce(
          nullif(btrim(variant_source.cost_snapshot->>'warehouse_country'),''),
          nullif(btrim(supplier.source_country),''),
          ''
        )) ~ '^[A-Z]{2}$'
        then upper(coalesce(
          nullif(btrim(variant_source.cost_snapshot->>'warehouse_country'),''),
          nullif(btrim(supplier.source_country),'')
        ))
        else 'ZZ'
      end as origin_country
    from public.cart_items item
    join public.carts cart on cart.id=item.cart_id
    join public.products product on product.id=item.product_id
    join public.global_product_sources source on source.product_id=product.id
    join public.global_dropship_suppliers supplier on supplier.id=source.supplier_id
    left join public.product_variants variant
      on variant.id=item.variant_id and variant.product_id=product.id
    left join lateral (
      select source_variant.value->'source_cost_snapshot' as cost_snapshot
      from jsonb_array_elements(
        case when jsonb_typeof(source.source_variants)='array' then source.source_variants else '[]'::jsonb end
      ) with ordinality as source_variant(value,ordinality)
      where variant.id is not null and source_variant.ordinality=variant.sort_order+1
      limit 1
    ) variant_source on true
    where cart.user_id=v_customer and product.catalog_scope='global'
  ), origin_shipping as (
    select origin_country,
      round(sum(shipping_cost*fx_rate*quantity),2) as supplier_shipping_egp
    from lines
    group by origin_country
  )
  select
    count(*)::integer,
    coalesce((select round(sum(
      (case when line.discount_price is not null and line.discount_price<line.price
        then line.discount_price else line.price end + line.price_delta)*line.quantity
    ),2) from lines line),0),
    coalesce((select round(sum(round(
      (case when line.discount_price is not null and line.discount_price<line.price
        then line.discount_price else line.price end + line.price_delta)*line.quantity*line.tax_rate/100,2
    )),2) from lines line),0),
    coalesce((select round(sum(public.calculate_global_customer_shipping_fee(
      shipping.supplier_shipping_egp,v_shipping_rate
    )),2) from origin_shipping shipping),0)
  into v_priced_global_count,v_product_amount,v_tax_amount,v_international_shipping
  from lines;

  if v_cart_global_count<>v_priced_global_count then
    raise exception 'A global cart item is missing its supplier shipping data' using errcode='23514';
  end if;

  return jsonb_build_object(
    'has_global_items',v_cart_global_count>0,
    'product_amount_egp',v_product_amount,
    'tax_amount_egp',v_tax_amount,
    'international_shipping_egp',v_international_shipping,
    'cod_deposit_percent',v_deposit_percent,
    'cod_deposit_egp',round(v_international_shipping*v_deposit_percent/100,2),
    'cod_due_at_delivery_egp',round(v_product_amount+v_tax_amount+v_international_shipping
      -round(v_international_shipping*v_deposit_percent/100,2),2),
    'prepaid_due_now_egp',round(v_product_amount+v_tax_amount+v_international_shipping,2)
  );
end;
$$;

revoke all on function public.get_global_checkout_payment_preview() from public,anon;
grant execute on function public.get_global_checkout_payment_preview() to authenticated;

notify pgrst,'reload schema';
commit;
