begin;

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
returns boolean
language plpgsql
security definer
set search_path=''
as $$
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

create or replace function public.update_global_product_presentation_with_localization(
  p_product_id uuid,p_name jsonb,p_description jsonb,p_category_id uuid,p_images jsonb,
  p_sale_price numeric,p_discount_price numeric,p_eta_min integer,p_eta_max integer,p_return_policy jsonb,
  p_variant_names jsonb,p_localized_payload jsonb,p_translation_status text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_row jsonb; v_id uuid; v_name jsonb;
begin
  if jsonb_typeof(p_variant_names)<>'array' or jsonb_array_length(p_variant_names)>100
    or jsonb_typeof(coalesce(p_localized_payload,'{}'::jsonb))<>'object' or octet_length(coalesce(p_localized_payload,'{}'::jsonb)::text)>65536
    or coalesce(p_localized_payload,'{}'::jsonb)::text ~* '"(access[_-]?token|refresh[_-]?token|client[_-]?secret|password|api[_-]?key)"[[:space:]]*:'
    or p_translation_status is null or p_translation_status not in ('complete','partial','needs_review')
    or exists(select 1 from jsonb_array_elements(p_variant_names) item(value) group by item.value->>'id' having count(*)>1) then
    raise exception 'Global product localization input is invalid' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(p_variant_names) item(value)
    where jsonb_typeof(item.value)<>'object' or coalesce(item.value->>'id','') !~ '^[0-9a-f-]{36}$'
      or jsonb_typeof(item.value->'name')<>'object' or length(btrim(coalesce(item.value->'name'->>'ar','')))<1
      or length(btrim(coalesce(item.value->'name'->>'en','')))<1) then
    raise exception 'Global product variant name input is invalid' using errcode='22023';
  end if;
  perform public.update_global_product_presentation(p_product_id,p_name,p_description,p_category_id,p_images,
    p_sale_price,p_discount_price,p_eta_min,p_eta_max,p_return_policy);
  if (select count(*) from public.product_variants where product_id=p_product_id)
    <> jsonb_array_length(p_variant_names) then
    raise exception 'Global product variants changed while editing' using errcode='40001';
  end if;
  for v_row in select value from jsonb_array_elements(p_variant_names) loop
    v_id:=(v_row->>'id')::uuid; v_name:=v_row->'name';
    update public.product_variants set name=v_name where id=v_id and product_id=p_product_id;
    if not found then raise exception 'Global product variant was not found' using errcode='P0002'; end if;
  end loop;
  update public.global_product_sources set localized_payload=coalesce(p_localized_payload,'{}'::jsonb),
    translation_status=p_translation_status,
    translation_error_code=null,translation_updated_at=now(),updated_at=now()
    where product_id=p_product_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_localization_updated','product',p_product_id,
      jsonb_build_object('variant_count',jsonb_array_length(p_variant_names)));
  return true;
end;
$$;
revoke all on function public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text) from public,anon;
grant execute on function public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text) to authenticated;
grant execute on function public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text) to service_role;

notify pgrst, 'reload schema';

commit;
