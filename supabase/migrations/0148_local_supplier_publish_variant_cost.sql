begin;

create or replace function public.publish_local_dropship_product(p_source_product_id uuid,p_category_id uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_source public.local_dropship_products%rowtype;
  v_category public.categories%rowtype;
  v_store public.local_category_stores%rowtype;
  v_product_id uuid;
  v_store_slug text;
  v_variant jsonb;
  v_existing_variant_id uuid;
  v_variant_cost numeric;
  v_variant_price numeric;
  v_variant_name jsonb;
  v_variant_stock integer;
  v_variant_available boolean;
  v_margin numeric;
begin
  if auth.uid() is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage'))
  then
    raise exception 'Catalog publication permission required' using errcode='42501';
  end if;

  select * into v_source from public.local_dropship_products where id=p_source_product_id;
  if not found or v_source.source_status<> 'published' or not v_source.provider_available
    or v_source.supplier_cost_egp is null or v_source.supplier_cost_egp<=0
    or v_source.manual_stock_quantity is null or v_source.manual_stock_quantity<=0 or p_category_id is null
  then
    raise exception 'Local supplier product needs verified cost, stock, and availability' using errcode='23514';
  end if;

  select * into v_category from public.categories where id=p_category_id and is_active=true and parent_id is null;
  if not found then raise exception 'An active main category is required' using errcode='23514'; end if;

  v_store_slug := 'local-' || coalesce(nullif(trim(both '-' from regexp_replace(lower(coalesce(v_category.slug,'')),'[^a-z0-9-]+','-','g')),''),'category') || '-' || substr(replace(v_category.id::text,'-',''),1,8);
  insert into public.local_category_stores(category_id,store_slug,name,image_url,description,status)
    values(v_category.id,v_store_slug,jsonb_build_object('ar','منتجات محلية','en','Local Products'),v_category.image_url,jsonb_build_object('ar','منتجات الموردين المحليين المعتمدة','en','Approved local supplier products'),'active')
    on conflict(category_id) do update set updated_at=now()
    returning * into v_store;

  select product_id into v_product_id
  from public.local_dropship_platform_store_products
  where source_product_id=v_source.id;

  if v_product_id is null then
    insert into public.products(vendor_id,catalog_scope,local_store_id,category_id,slug,name,description,images,sku,barcode,price,stock_quantity,is_available)
      values(
        null,'local',v_store.id,v_category.id,
        'local-'||lower(replace(v_source.external_product_id,' ','-'))||'-'||substr(v_source.id::text,1,8),
        v_source.name,v_source.description,v_source.images,
        'LP-'||upper(substr(replace(v_source.id::text,'-',''),1,16)),
        v_source.external_sku,
        v_source.supplier_cost_egp,
        coalesce(v_source.manual_stock_quantity,0),
        true
      ) returning id into v_product_id;

    insert into public.local_dropship_platform_store_products(source_product_id,product_id,supplier_cost_snapshot,sale_price_snapshot,source_status)
      values(v_source.id,v_product_id,v_source.supplier_cost_egp,v_source.supplier_cost_egp,'active');
  else
    update public.products set
      category_id=v_category.id,
      local_store_id=v_store.id,
      name=v_source.name,
      description=v_source.description,
      images=v_source.images,
      barcode=v_source.external_sku,
      stock_quantity=coalesce(v_source.manual_stock_quantity,0),
      is_available=true,
      updated_at=now()
    where id=v_product_id;
  end if;

  update public.local_dropship_products set category_id=v_category.id,platform_product_id=v_product_id,updated_at=now() where id=v_source.id;

  v_margin := coalesce((v_source.source_payload->'pricing_reference'->>'profit_percent')::numeric,0);
  update public.products set
    price=round(v_source.supplier_cost_egp*(1+v_margin/100),2),
    updated_at=now()
  where id=v_product_id;

  update public.local_dropship_platform_store_products set
    supplier_cost_snapshot=v_source.supplier_cost_egp,
    sale_price_snapshot=(select price from public.products where id=v_product_id),
    source_status='active',
    updated_at=now()
  where source_product_id=v_source.id;

  if jsonb_typeof(v_source.variants)='array' then
    for v_variant in select value from jsonb_array_elements(v_source.variants) loop
      v_variant_cost:=nullif(v_variant->>'supplier_cost_egp','')::numeric;
      v_variant_available:=coalesce((v_variant->>'is_available')::boolean,false);
      v_variant_stock:=coalesce(nullif(v_variant->>'stock_quantity','')::integer,v_source.manual_stock_quantity);
      if v_variant_available and v_variant_stock>0 and (v_variant_cost is null or v_variant_cost<=0) then
        raise exception 'An available local product variant needs a verified positive supplier cost' using errcode='23514';
      end if;
      if v_variant_cost is null or v_variant_cost<=0 then
        v_variant_cost:=v_source.supplier_cost_egp;
      end if;
      v_variant_price:=round(v_variant_cost*(1+v_margin/100),2);
      v_variant_name:=jsonb_build_object('ar',coalesce(v_variant->>'key',v_variant->>'name','خيار'),'en',coalesce(v_variant->>'key',v_variant->>'name','Option'));
      v_variant_available:=v_variant_available and v_variant_stock>0;
      select product_variant_id into v_existing_variant_id
      from public.local_dropship_platform_store_variants
      where source_product_id=v_source.id and external_variant_id=v_variant->>'_id';
      if v_existing_variant_id is not null then
        update public.product_variants set
          name=v_variant_name,
          sku=nullif(v_variant->>'sku',''),
          barcode=nullif(v_variant->>'barcode',''),
          price_delta=round(v_variant_price-(select price from public.products where id=v_product_id),2),
          stock_quantity=v_variant_stock,
          is_available=v_variant_available
        where id=v_existing_variant_id and product_id=v_product_id;
        update public.local_dropship_platform_store_variants set
          supplier_cost_snapshot=v_variant_cost,
          sale_price_snapshot=v_variant_price,
          provider_available=v_variant_available,
          updated_at=now()
        where source_product_id=v_source.id and external_variant_id=v_variant->>'_id';
      elsif nullif(v_variant->>'_id','') is not null then
        insert into public.product_variants(product_id,name,sku,barcode,price_delta,stock_quantity,is_available)
          values(v_product_id,v_variant_name,nullif(v_variant->>'sku',''),nullif(v_variant->>'barcode',''),round(v_variant_price-(select price from public.products where id=v_product_id),2),v_variant_stock,v_variant_available)
          returning id into v_existing_variant_id;
        insert into public.local_dropship_platform_store_variants(source_product_id,product_variant_id,external_variant_id,supplier_cost_snapshot,sale_price_snapshot,provider_available)
          values(v_source.id,v_existing_variant_id,v_variant->>'_id',v_variant_cost,v_variant_price,v_variant_available);
      end if;
    end loop;
  end if;
  return v_product_id;
end;
$$;

revoke all on function public.publish_local_dropship_product(uuid,uuid) from public,anon;
grant execute on function public.publish_local_dropship_product(uuid,uuid) to authenticated;

commit;
