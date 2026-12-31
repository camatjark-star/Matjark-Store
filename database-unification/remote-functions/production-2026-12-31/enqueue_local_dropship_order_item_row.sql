CREATE OR REPLACE FUNCTION public.enqueue_local_dropship_order_item_row(p_item order_items)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order public.orders%rowtype;
  v_source public.local_dropship_products%rowtype;
  v_merchant_link public.local_dropship_store_products%rowtype;
  v_platform_link public.local_dropship_platform_store_products%rowtype;
  v_supplier_order_id uuid;
  v_external_variant_id text;
  v_supplier_cost numeric;
  v_is_platform_local boolean:=false;
begin
  select * into v_order from public.orders where id=p_item.order_id;
  if not found or v_order.fulfillment_type<>'local' then return; end if;
  if v_order.vendor_id is not null and v_order.local_store_id is null then
    select * into v_merchant_link from public.local_dropship_store_products
      where product_id=p_item.product_id and vendor_id=v_order.vendor_id and source_status='active';
    if not found then return; end if;
    select * into v_source from public.local_dropship_products where id=v_merchant_link.source_product_id;
    v_supplier_cost:=v_merchant_link.supplier_cost_snapshot;
  elsif v_order.vendor_id is null and v_order.local_store_id is not null then
    select * into v_platform_link from public.local_dropship_platform_store_products
      where product_id=p_item.product_id and source_status='active';
    if not found then return; end if;
    v_is_platform_local:=true;
    select * into v_source from public.local_dropship_products where id=v_platform_link.source_product_id;
    v_supplier_cost:=v_platform_link.supplier_cost_snapshot;
  else
    return;
  end if;
  if v_source.id is null or v_source.source_status<>'published' or not v_source.provider_available then
    raise exception 'Local supplier source is no longer available' using errcode='23514';
  end if;
  if not exists(select 1 from public.local_dropship_providers provider
      where provider.id=v_source.provider_id and provider.integration_status='connected') then
    raise exception 'Local supplier platform is not connected' using errcode='23514';
  end if;
  if lower(coalesce(v_order.payment_status::text,''))<>'paid'
    and lower(coalesce(v_order.payment_method::text,'')) not in ('cash','cod','cash_on_delivery') then
    return;
  end if;
  if p_item.variant_id is not null then
    if v_is_platform_local then
      select source_variant.external_variant_id,source_variant.supplier_cost_snapshot
        into v_external_variant_id,v_supplier_cost
      from public.local_dropship_platform_store_variants source_variant
      where source_variant.source_product_id=v_source.id
        and source_variant.product_variant_id=p_item.variant_id and source_variant.provider_available;
    else
      select source_variant.external_variant_id,coalesce(source_variant.supplier_cost_snapshot,v_supplier_cost)
        into v_external_variant_id,v_supplier_cost
      from public.local_dropship_store_product_variants source_variant
      where source_variant.store_product_id=v_merchant_link.id
        and source_variant.product_variant_id=p_item.variant_id and source_variant.provider_available;
    end if;
    if v_external_variant_id is null then
      raise exception 'Supplier variant is no longer available' using errcode='23514';
    end if;
  end if;
  if v_supplier_cost is null then
    raise exception 'Supplier cost snapshot is missing' using errcode='23514';
  end if;
  if lower(coalesce(v_order.payment_method::text,'')) in ('cash','cod','cash_on_delivery')
    and not exists(select 1 from public.local_dropship_providers provider
      where provider.id=v_source.provider_id and provider.integration_status='connected'
        and provider.customer_cod_supported) then
    raise exception 'Cash on delivery is not enabled for this local supplier' using errcode='23514';
  end if;

  insert into public.local_dropship_orders(order_id,vendor_id,local_store_id,provider_id,idempotency_key,status)
    values(v_order.id,v_order.vendor_id,v_order.local_store_id,v_source.provider_id,
      'order:'||v_order.id::text||':local:'||v_source.provider_id,'awaiting_dispatch')
    on conflict(order_id,provider_id) do update set updated_at=now()
    returning id into v_supplier_order_id;
  insert into public.local_dropship_order_items(
    supplier_order_id,order_item_id,source_product_id,external_product_id,external_variant_id,
    quantity,supplier_unit_cost,customer_unit_price
  ) values(
    v_supplier_order_id,p_item.id,v_source.id,v_source.external_product_id,v_external_variant_id,
    p_item.quantity,v_supplier_cost,p_item.unit_price
  ) on conflict(order_item_id) do nothing;
  update public.local_dropship_orders supplier_order set
    supplier_cost_total=(select coalesce(sum(i.supplier_unit_cost*i.quantity),0)
      from public.local_dropship_order_items i where i.supplier_order_id=supplier_order.id),
    customer_sales_total=(select coalesce(sum(i.customer_unit_price*i.quantity),0)
      from public.local_dropship_order_items i where i.supplier_order_id=supplier_order.id),
    updated_at=now()
  where supplier_order.id=v_supplier_order_id;
end;
$function$

