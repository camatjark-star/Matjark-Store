begin;

alter table public.global_product_sources
  drop constraint if exists global_product_sources_source_status_check;
alter table public.global_product_sources
  add constraint global_product_sources_source_status_check
  check (source_status in ('draft','review','approved','published','paused','archived','rejected'));

create or replace function public.set_global_product_status(p_product_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_source public.global_product_sources%rowtype;
  v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_product_id is null or p_status is null or p_status not in ('review','approved','published','paused','archived','rejected') then
    raise exception 'Invalid global product status' using errcode='22023';
  end if;
  select * into v_source from public.global_product_sources where product_id=p_product_id for update;
  if not found then raise exception 'Global product not found' using errcode='P0002'; end if;
  if p_status='published' and (v_source.approved_at is null or not exists(
    select 1 from public.products p join public.global_dropship_suppliers s on s.id=v_source.supplier_id
    where p.id=p_product_id and p.catalog_scope='global' and p.admin_deleted_at is null
      and p.price>0 and (v_source.allow_loss or coalesce(nullif(p.discount_price,0),p.price)>=v_source.landed_cost_snapshot)
      and p.category_id is not null and jsonb_array_length(p.images)>0
      and p.stock_quantity>0 and s.status='active'
      and (not exists(select 1 from public.product_variants pv where pv.product_id=p.id)
        or exists(select 1 from public.product_variants pv where pv.product_id=p.id and pv.is_available and pv.stock_quantity>0))
  )) then
    raise exception 'A global product needs an active supplier and available stock; it must also be approved, complete, priced, imaged, and categorized before publishing' using errcode='23514';
  end if;
  update public.global_product_sources set
    source_status=p_status,
    approved_by=case when p_status='approved' then v_actor else approved_by end,
    approved_at=case when p_status='approved' then now() else approved_at end,
    updated_at=now()
    where product_id=p_product_id;
  update public.products set is_available=(p_status='published'),updated_at=now()
    where id=p_product_id and catalog_scope='global';
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_status_changed','product',p_product_id,
      jsonb_build_object('from',v_source.source_status,'to',p_status));
  return true;
end;
$$;
revoke all on function public.set_global_product_status(uuid,text) from public,anon;
grant execute on function public.set_global_product_status(uuid,text) to authenticated;

create or replace function public.persist_global_product_import_metadata(
  p_product_id uuid,
  p_images jsonb,
  p_variants jsonb,
  p_price jsonb,
  p_idempotency_key text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_source public.global_product_sources%rowtype;
  v_row jsonb;
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  select * into v_source from public.global_product_sources where product_id=p_product_id for update;
  if not found then raise exception 'Global product source was not found' using errcode='P0002'; end if;
  if p_idempotency_key is null or length(p_idempotency_key) not between 1 and 200
    or jsonb_typeof(p_images)<>'array' or jsonb_array_length(p_images)>12
    or jsonb_typeof(p_variants)<>'array' or jsonb_array_length(p_variants)>100
    or jsonb_typeof(p_price)<>'object'
    or upper(coalesce(p_price->>'currency','')) !~ '^[A-Z]{3}$'
    or coalesce((p_price->>'supplier_cost')::numeric,-1)<0
    or coalesce((p_price->>'shipping_cost')::numeric,-1)<0
    or coalesce((p_price->>'fx_rate')::numeric,0)<=0
    or coalesce((p_price->>'landed_cost_egp')::numeric,-1)<0
    or coalesce((p_price->>'sale_price_egp')::numeric,0)<=0
    or coalesce((p_price->>'margin_percent')::numeric,-1)<0 then
    raise exception 'Global product import metadata is invalid' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(p_images) image(value)
    where jsonb_typeof(image.value)<>'object'
      or coalesce(image.value->>'source_url','') !~ '^https://[^[:space:]]{1,2000}$'
      or coalesce(image.value->>'stored_url','') !~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/product-media/'
  ) then raise exception 'Global product image metadata is invalid' using errcode='22023'; end if;
  if exists(select 1 from jsonb_array_elements(p_variants) variant(value)
    where jsonb_typeof(variant.value)<>'object'
      or coalesce(variant.value->>'external_variant_id','')=''
      or coalesce((variant.value->>'stock_quantity')::integer,-1)<0
      or coalesce(upper(variant.value->>'supplier_currency'),'') !~ '^[A-Z]{3}$'
      or coalesce((variant.value->>'supplier_price')::numeric,-1)<0
      or coalesce((variant.value->>'supplier_shipping')::numeric,-1)<0
      or coalesce(variant.value->'original_payload','{}'::jsonb)::text ~* '"(access[_-]?token|refresh[_-]?token|client[_-]?secret|password|api[_-]?key)"[[:space:]]*:'
  ) then raise exception 'Global product variant metadata is invalid' using errcode='22023'; end if;

  if exists(select 1 from public.global_product_sync_logs
    where provider_id=v_source.provider_id and idempotency_key=p_idempotency_key and status='completed') then
    return true;
  end if;

  update public.global_product_images set deleted_at=now()
    where product_id=p_product_id and deleted_at is null
      and source_url not in (select image.value->>'source_url' from jsonb_array_elements(p_images) image(value));
  for v_row in select value from jsonb_array_elements(p_images) loop
    insert into public.global_product_images(product_id,source_url,stored_url,sort_order,is_primary,deleted_at)
      values(p_product_id,v_row->>'source_url',v_row->>'stored_url',coalesce((v_row->>'sort_order')::integer,0),coalesce((v_row->>'is_primary')::boolean,false),null)
      on conflict(product_id,source_url) do update set stored_url=excluded.stored_url,sort_order=excluded.sort_order,
        is_primary=excluded.is_primary,deleted_at=null;
  end loop;

  update public.global_product_variants set deleted_at=now(),is_available=false,updated_at=now()
    where product_id=p_product_id and deleted_at is null
      and external_variant_id not in (select variant.value->>'external_variant_id' from jsonb_array_elements(p_variants) variant(value));
  for v_row in select value from jsonb_array_elements(p_variants) loop
    insert into public.global_product_variants(product_id,external_variant_id,name,sku,stock_quantity,is_available,
      supplier_currency,supplier_price,supplier_shipping,original_payload,deleted_at,updated_at)
      values(p_product_id,v_row->>'external_variant_id',coalesce(v_row->'name','{}'::jsonb),nullif(v_row->>'sku',''),
        (v_row->>'stock_quantity')::integer,coalesce((v_row->>'is_available')::boolean,false),upper(v_row->>'supplier_currency'),
        (v_row->>'supplier_price')::numeric,(v_row->>'supplier_shipping')::numeric,coalesce(v_row->'original_payload','{}'::jsonb),null,now())
      on conflict(product_id,external_variant_id) do update set name=excluded.name,sku=excluded.sku,
        stock_quantity=excluded.stock_quantity,is_available=excluded.is_available,supplier_currency=excluded.supplier_currency,
        supplier_price=excluded.supplier_price,supplier_shipping=excluded.supplier_shipping,
        original_payload=excluded.original_payload,deleted_at=null,updated_at=now();
  end loop;

  insert into public.global_product_prices(product_id,currency,supplier_cost,shipping_cost,fx_rate,landed_cost_egp,sale_price_egp,margin_percent,pricing_snapshot)
    values(p_product_id,upper(p_price->>'currency'),(p_price->>'supplier_cost')::numeric,(p_price->>'shipping_cost')::numeric,
      (p_price->>'fx_rate')::numeric,(p_price->>'landed_cost_egp')::numeric,(p_price->>'sale_price_egp')::numeric,
      (p_price->>'margin_percent')::numeric,coalesce(p_price->'pricing_snapshot','{}'::jsonb));
  insert into public.global_product_sync_logs(provider_id,product_id,external_product_id,sync_type,status,completed_at,
    response_metadata,idempotency_key,created_by)
    values(v_source.provider_id,p_product_id,v_source.external_product_id,'manual_import','completed',now(),
      jsonb_build_object('images',jsonb_array_length(p_images),'variants',jsonb_array_length(p_variants)),p_idempotency_key,v_actor);
  return true;
end;
$$;
revoke all on function public.persist_global_product_import_metadata(uuid,jsonb,jsonb,jsonb,text) from public,anon,authenticated;

create or replace function public.create_global_catalog_product_with_metadata(
  p_input jsonb,
  p_images jsonb,
  p_variants jsonb,
  p_price jsonb,
  p_idempotency_key text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_product_id uuid;
begin
  v_product_id:=public.create_global_catalog_product(p_input);
  perform public.persist_global_product_import_metadata(v_product_id,p_images,p_variants,p_price,p_idempotency_key);
  return v_product_id;
end;
$$;
revoke all on function public.create_global_catalog_product_with_metadata(jsonb,jsonb,jsonb,jsonb,text) from public,anon;
grant execute on function public.create_global_catalog_product_with_metadata(jsonb,jsonb,jsonb,jsonb,text) to authenticated;

create or replace function public.update_global_product_presentation(
  p_product_id uuid,
  p_name jsonb,
  p_description jsonb,
  p_category_id uuid,
  p_images jsonb,
  p_sale_price numeric,
  p_discount_price numeric,
  p_eta_min integer,
  p_eta_max integer,
  p_return_policy jsonb
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_source public.global_product_sources%rowtype;
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  select * into v_source from public.global_product_sources where product_id=p_product_id for update;
  if not found then raise exception 'Global product source was not found' using errcode='P0002'; end if;
  if jsonb_typeof(p_name)<>'object' or length(btrim(coalesce(p_name->>'ar','')))<2
    or jsonb_typeof(p_description)<>'object' or jsonb_typeof(p_images)<>'array'
    or jsonb_array_length(p_images)=0 or jsonb_array_length(p_images)>12
    or exists(select 1 from jsonb_array_elements(p_images) image(value)
      where jsonb_typeof(image.value)<>'string'
        or (image.value#>>'{}') !~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/product-media/')
    or p_sale_price is null or p_sale_price<=0
    or (p_discount_price is not null and (p_discount_price<=0 or p_discount_price>=p_sale_price))
    or p_eta_min is null or p_eta_max is null or p_eta_min<0 or p_eta_max<p_eta_min
    or jsonb_typeof(coalesce(p_return_policy,'{}'::jsonb))<>'object' then
    raise exception 'Global product presentation is invalid' using errcode='22023';
  end if;
  if p_category_id is not null and not exists(select 1 from public.categories where id=p_category_id and is_active) then
    raise exception 'Global category is inactive or missing' using errcode='23514';
  end if;
  if p_sale_price<v_source.landed_cost_snapshot and not v_source.allow_loss then
    raise exception 'Sale price is below landed cost' using errcode='23514';
  end if;
  if p_discount_price is not null and p_discount_price<v_source.landed_cost_snapshot and not v_source.allow_loss then
    raise exception 'Discount price is below landed cost' using errcode='23514';
  end if;

  update public.products set name=p_name,description=p_description,category_id=p_category_id,images=p_images,
    price=p_sale_price,discount_price=p_discount_price,global_eta_days_min=p_eta_min,global_eta_days_max=p_eta_max,
    global_return_policy=coalesce(p_return_policy,'{}'::jsonb),updated_at=now()
    where id=p_product_id and catalog_scope='global';
  update public.global_product_sources set sale_price_snapshot=p_sale_price,updated_at=now() where product_id=p_product_id;
  update public.global_product_images set deleted_at=now()
    where product_id=p_product_id and deleted_at is null
      and source_url not in (select image.value#>>'{}' from jsonb_array_elements(p_images) image(value));
  insert into public.global_product_images(product_id,source_url,stored_url,sort_order,is_primary,deleted_at)
    select p_product_id,image.value#>>'{}',image.value#>>'{}',(image.ordinality-1)::integer,image.ordinality=1,null
    from jsonb_array_elements(p_images) with ordinality as image(value,ordinality)
    on conflict(product_id,source_url) do update set stored_url=excluded.stored_url,sort_order=excluded.sort_order,
      is_primary=excluded.is_primary,deleted_at=null;
  insert into public.global_product_prices(product_id,currency,supplier_cost,shipping_cost,fx_rate,landed_cost_egp,
    sale_price_egp,margin_percent,pricing_snapshot)
    values(p_product_id,v_source.supplier_currency,v_source.supplier_cost,v_source.international_shipping_cost,
      v_source.fx_rate,v_source.landed_cost_snapshot,p_sale_price,
      case when v_source.landed_cost_snapshot>0 then greatest(0,round(((p_sale_price-v_source.landed_cost_snapshot)/v_source.landed_cost_snapshot)*100,4)) else 0 end,
      jsonb_build_object('method','admin_edit','actor_id',v_actor));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_presentation_updated','product',p_product_id,
      jsonb_build_object('sale_price',p_sale_price,'category_changed',true));
  return true;
end;
$$;
revoke all on function public.update_global_product_presentation(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb) from public,anon;
grant execute on function public.update_global_product_presentation(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb) to authenticated;

commit;