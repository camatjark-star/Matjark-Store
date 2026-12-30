begin;

alter table public.local_dropship_products
  add column if not exists manual_category_id uuid references public.categories(id) on delete set null;

alter table public.local_dropship_store_product_variants
  add column if not exists supplier_cost_snapshot numeric(14,2),
  add column if not exists sale_price_snapshot numeric(14,2);

do $$
declare
  v_owner_id uuid;
  v_category_id uuid;
  v_vendor_id uuid;
begin
  select id into v_owner_id
  from public.profiles
  where role='super_admin'::public.user_role and is_active
  order by created_at
  limit 1;

  if v_owner_id is not null then
    select id into v_vendor_id
    from public.vendors
    where slug='local-products'
    limit 1;

    if v_vendor_id is null then
      select id into v_category_id
      from public.categories
      where is_active
      order by sort_order, created_at
      limit 1;

      insert into public.vendors(
        owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,
        category_id,store_address,status,is_open,slug,description,settings,
        rating,created_at,updated_at
      ) values (
        v_owner_id,'منتجات محلية','إدارة متجرك','0000000000','platform@matjark.local',
        'MATJARK-LOCAL-CATALOG','MATJARK-LOCAL-CATALOG',v_category_id,
        'متجرك','approved',true,'local-products',
        '{"ar":"منتجات محلية مستوردة من موردين معتمدين","en":"Locally sourced imported products"}'::jsonb,
        '{"platform_unified_store":true,"catalog_source":"local_dropshipping"}'::jsonb,
        0,now(),now()
      ) returning id into v_vendor_id;
    else
      update public.vendors
      set business_name='منتجات محلية',
          status='approved',
          is_open=true,
          description='{"ar":"منتجات محلية مستوردة من موردين معتمدين","en":"Locally sourced imported products"}'::jsonb,
          settings=coalesce(settings,'{}'::jsonb)||'{"platform_unified_store":true,"catalog_source":"local_dropshipping"}'::jsonb,
          updated_at=now()
      where id=v_vendor_id;
    end;

    insert into public.vendor_categories(vendor_id,category_id)
    select v_vendor_id,c.id
    from public.categories c
    where c.is_active
    on conflict do nothing;
  end if;
end;
$$;

create or replace function public.ensure_local_products_unified_store()
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_owner_id uuid;
  v_category_id uuid;
  v_vendor_id uuid;
begin
  select id into v_vendor_id
  from public.vendors
  where slug='local-products'
  limit 1;

  if v_vendor_id is not null then
    update public.vendors
    set business_name='منتجات محلية',
        status='approved',
        is_open=true,
        description='{"ar":"منتجات محلية مستوردة من موردين معتمدين","en":"Locally sourced imported products"}'::jsonb,
        settings=coalesce(settings,'{}'::jsonb)||'{"platform_unified_store":true,"catalog_source":"local_dropshipping"}'::jsonb,
        updated_at=now()
    where id=v_vendor_id;
    return v_vendor_id;
  end;

  select id into v_owner_id
  from public.profiles
  where role='super_admin'::public.user_role and is_active
  order by created_at
  limit 1;

  if v_owner_id is null then
    return null;
  end;

  select id into v_category_id
  from public.categories
  where is_active
  order by sort_order,created_at
  limit 1;

  insert into public.vendors(
    owner_id,business_name,owner_name,phone,email,commercial_register,tax_number,
    category_id,store_address,status,is_open,slug,description,settings,
    rating,created_at,updated_at
  ) values (
    v_owner_id,'منتجات محلية','إدارة متجرك','0000000000','platform@matjark.local',
    'MATJARK-LOCAL-CATALOG','MATJARK-LOCAL-CATALOG',v_category_id,
    'متجرك','approved',true,'local-products',
    '{"ar":"منتجات محلية مستوردة من موردين معتمدين","en":"Locally sourced imported products"}'::jsonb,
    '{"platform_unified_store":true,"catalog_source":"local_dropshipping"}'::jsonb,
    0,now(),now()
  ) returning id into v_vendor_id;

  insert into public.vendor_categories(vendor_id,category_id)
  select v_vendor_id,c.id
  from public.categories c
  where c.is_active
  on conflict do nothing;

  return v_vendor_id;
end;
$$;

revoke all on function public.ensure_local_products_unified_store() from public,anon,authenticated;
grant execute on function public.ensure_local_products_unified_store() to service_role;

create or replace function public.sync_local_dropship_unified_store_product(p_source_product_id uuid)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_source public.local_dropship_products%rowtype;
  v_vendor public.vendors%rowtype;
  v_provider public.local_dropship_providers%rowtype;
  v_category public.categories%rowtype;
  v_internal public.vendor_product_categories%rowtype;
  v_mapping public.local_dropship_store_products%rowtype;
  v_product_id uuid;
  v_store_product_id uuid;
  v_variant_product_id uuid;
  v_variant jsonb;
  v_variant_name text;
  v_variant_cost numeric;
  v_variant_price numeric;
  v_variant_stock integer;
  v_variant_available boolean;
  v_external_variant_id text;
  v_stock integer;
  v_sale_price numeric;
  v_sku text;
  v_category_term text;
begin
  select * into v_source
  from public.local_dropship_products
  where id=p_source_product_id
  for update;
  if not found then
    return null;
  end;

  v_vendor.id:=public.ensure_local_products_unified_store();
  if v_vendor.id is null then
    raise exception 'Cannot create the unified local products store without an active super administrator';
  end;
  select * into v_vendor
  from public.vendors
  where id=v_vendor.id;
  if not found then
    raise exception 'The unified local products store is unavailable';
  end;

  select * into v_provider
  from public.local_dropship_providers
  where id=v_source.provider_id;

  select * into v_mapping
  from public.local_dropship_store_products
  where vendor_id=v_vendor.id and source_product_id=v_source.id
  limit 1;

  if v_source.source_status<> 'published'
     or not v_source.provider_available
     or v_provider.integration_status<> 'connected'
     or v_source.supplier_cost_egp is null
     or jsonb_typeof(v_source.images)<> 'array'
     or jsonb_array_length(v_source.images)=0
     or char_length(coalesce(v_source.name->>'ar',v_source.name->>'en',''))<2 then
    if v_mapping.id is not null then
      update public.local_dropship_store_products
      set source_status=case when v_source.source_status='published' then 'paused' else 'unavailable' end,
          updated_at=now()
      where id=v_mapping.id;
      update public.products
      set is_available=false,updated_at=now()
      where id=v_mapping.product_id;
    end;
    return v_mapping.product_id;
  end;

  if v_source.manual_category_id is not null then
    select c.* into v_category
    from public.categories c
    where c.id=v_source.manual_category_id and c.is_active;
  else
    v_category_term:=lower(btrim(coalesce(v_source.category_name,'')));
    if v_category_term<>'' then
      select c.* into v_category
      from public.categories c
      where c.is_active
        and (
          lower(btrim(coalesce(c.name->>'ar','')))=v_category_term
          or lower(btrim(coalesce(c.name->>'en','')))=v_category_term
          or lower(c.slug)=v_category_term
          or (nullif(lower(btrim(coalesce(c.name->>'ar',''))),'') is not null
            and position(lower(btrim(c.name->>'ar')) in v_category_term)>0)
          or (nullif(lower(btrim(coalesce(c.name->>'en',''))),'') is not null
            and position(lower(btrim(c.name->>'en')) in v_category_term)>0)
        )
      order by c.sort_order,c.created_at
      limit 1;
    end if;
  end;

  if v_mapping.id is not null and v_category.id is null then
    select c.* into v_category
    from public.products p
    join public.categories c on c.id=p.category_id
    where p.id=v_mapping.product_id;
  end;

  if v_category.id is null then
    return v_mapping.product_id;
  end;

  insert into public.vendor_categories(vendor_id,category_id)
  values(v_vendor.id,v_category.id)
  on conflict do nothing;

  select * into v_internal
  from public.vendor_product_categories
  where vendor_id=v_vendor.id
    and (
      name->>'ar'=v_category.name->>'ar'
      or name->>'en'=v_category.name->>'en'
    )
  limit 1;

  if v_internal.id is null then
    insert into public.vendor_product_categories(vendor_id,name,sort_order,is_active)
    values(v_vendor.id,v_category.name,v_category.sort_order,true)
    returning * into v_internal;
  else
    update public.vendor_product_categories
    set name=v_category.name,is_active=true,sort_order=v_category.sort_order,updated_at=now()
    where id=v_internal.id;
  end;

  v_stock:=coalesce(v_source.manual_stock_quantity,0);
  if v_source.manual_stock_quantity is null and jsonb_typeof(v_source.variants)='array' then
    select coalesce(sum(coalesce(nullif(variant->>'stock_quantity','')::integer,0)),0)
      into v_stock
      from jsonb_array_elements(v_source.variants) variant;
  end;
  v_sale_price:=coalesce(v_source.source_price,v_source.supplier_cost_egp);
  if v_sale_price<v_source.supplier_cost_egp then
    v_sale_price:=v_source.supplier_cost_egp;
  end;
  v_sku:='LD-'||upper(substr(replace(md5(v_source.provider_id||':'||v_source.external_product_id),'-',''),1,20));

  if v_mapping.id is not null then
    v_product_id:=v_mapping.product_id;
    update public.products
    set name=v_source.name,
        description=v_source.description,
        images=v_source.images,
        category_id=v_category.id,
        vendor_product_category_id=v_internal.id,
        price=v_sale_price,
        stock_quantity=v_stock,
        is_available=true,
        in_stock=(v_stock>0),
        sku=coalesce(sku,v_sku),
        barcode=v_source.external_sku,
        catalog_scope='local',
        updated_at=now()
    where id=v_product_id;

    update public.local_dropship_store_products
    set markup_egp=greatest(v_sale_price-v_source.supplier_cost_egp,0),
        supplier_cost_snapshot=v_source.supplier_cost_egp,
        sale_price_snapshot=v_sale_price,
        source_status='active',
        updated_at=now()
    where id=v_mapping.id
    returning id into v_store_product_id;
  else
    insert into public.products(
      vendor_id,category_id,vendor_product_category_id,catalog_scope,name,description,images,
      sku,barcode,price,stock_quantity,is_available,in_stock
    ) values(
      v_vendor.id,v_category.id,v_internal.id,'local',v_source.name,v_source.description,v_source.images,
      v_sku,v_source.external_sku,v_sale_price,v_stock,true,v_stock>0
    ) returning id into v_product_id;

    insert into public.local_dropship_store_products(
      source_product_id,vendor_id,product_id,markup_egp,
      supplier_cost_snapshot,sale_price_snapshot,source_status
    ) values(
      v_source.id,v_vendor.id,v_product_id,greatest(v_sale_price-v_source.supplier_cost_egp,0),
      v_source.supplier_cost_egp,v_sale_price,'active'
    ) returning id into v_store_product_id;
  end;

  if jsonb_typeof(v_source.variants)='array' then
    for v_variant in select value from jsonb_array_elements(v_source.variants) loop
      v_external_variant_id:=nullif(v_variant->>'_id','');
      v_variant_name:=coalesce(nullif(v_variant->>'key',''),nullif(v_variant->>'name',''),'خيار');
      v_variant_cost:=coalesce(nullif(v_variant->>'supplier_cost_egp','')::numeric,v_source.supplier_cost_egp);
      v_variant_stock:=coalesce(nullif(v_variant->>'stock_quantity','')::integer,
        coalesce(v_source.manual_stock_quantity,0));
      v_variant_available:=coalesce((v_variant->>'is_available')::boolean,true)
        and (v_variant_stock>0 or v_source.manual_stock_quantity is null);
      v_variant_price:=greatest(v_sale_price+(v_variant_cost-v_source.supplier_cost_egp),v_variant_cost);

      if v_external_variant_id is not null then
        select pv.id into v_variant_product_id
        from public.local_dropship_store_product_variants mapping
        join public.product_variants pv on pv.id=mapping.product_variant_id
        where mapping.store_product_id=v_store_product_id
          and mapping.external_variant_id=v_external_variant_id;
      else
        v_variant_product_id:=null;
      end;

      if v_variant_product_id is null then
        insert into public.product_variants(
          product_id,name,size,color,sku,barcode,price_delta,stock_quantity,is_available
        ) values(
          v_product_id,jsonb_build_object('ar',v_variant_name,'en',v_variant_name),
          nullif(v_variant->>'size',''),nullif(v_variant->>'color',''),
          nullif(v_variant->>'sku',''),nullif(v_variant->>'barcode',''),
          v_variant_price-v_sale_price,v_variant_stock,v_variant_available
        ) returning id into v_variant_product_id;
      else
        update public.product_variants
        set name=jsonb_build_object('ar',v_variant_name,'en',v_variant_name),
            size=nullif(v_variant->>'size',''),
            color=nullif(v_variant->>'color',''),
            sku=nullif(v_variant->>'sku',''),
            barcode=nullif(v_variant->>'barcode',''),
            price_delta=v_variant_price-v_sale_price,
            stock_quantity=v_variant_stock,
            is_available=v_variant_available,
            updated_at=now()
        where id=v_variant_product_id;
      end;

      if v_external_variant_id is not null then
        insert into public.local_dropship_store_product_variants(
          store_product_id,product_variant_id,external_variant_id,
          supplier_cost_snapshot,sale_price_snapshot,provider_available
        ) values(
          v_store_product_id,v_variant_product_id,v_external_variant_id,
          v_variant_cost,v_variant_price,v_variant_available
        )
        on conflict(store_product_id,external_variant_id) do update
        set product_variant_id=excluded.product_variant_id,
            supplier_cost_snapshot=excluded.supplier_cost_snapshot,
            sale_price_snapshot=excluded.sale_price_snapshot,
            provider_available=excluded.provider_available;
      end;
    end loop;

    update public.product_variants pv
    set is_available=false,updated_at=now()
    where pv.product_id=v_product_id
      and not exists(
        select 1
        from public.local_dropship_store_product_variants mapping
        where mapping.store_product_id=v_store_product_id
          and mapping.product_variant_id=pv.id
          and mapping.provider_available
      );
  end;

  return v_product_id;
end;
$$;

revoke all on function public.sync_local_dropship_unified_store_product(uuid) from public,anon,authenticated;
grant execute on function public.sync_local_dropship_unified_store_product(uuid) to service_role;

create or replace function public.sync_local_dropship_unified_store()
returns integer
language plpgsql
security definer
set search_path=''
as $$
declare
  v_count integer:=0;
  v_source_id uuid;
begin
  for v_source_id in
    select id
    from public.local_dropship_products
    where source_status='published' and provider_available
  loop
    perform public.sync_local_dropship_unified_store_product(v_source_id);
    v_count:=v_count+1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.sync_local_dropship_unified_store() from public,anon,authenticated;
grant execute on function public.sync_local_dropship_unified_store() to service_role;

create or replace function public.trigger_sync_local_dropship_unified_store()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  perform public.sync_local_dropship_unified_store_product(new.id);
  return new;
end;
$$;

revoke all on function public.trigger_sync_local_dropship_unified_store() from public,anon,authenticated;

drop trigger if exists local_dropship_unified_store_sync on public.local_dropship_products;
create trigger local_dropship_unified_store_sync
  after insert or update of
    provider_id,external_product_id,name,description,images,category_name,manual_category_id,
    source_price,supplier_cost_egp,manual_stock_quantity,provider_available,
    variants,source_status
  on public.local_dropship_products
  for each row
  execute function public.trigger_sync_local_dropship_unified_store();

create or replace function public.set_local_dropship_product_category(
  p_source_product_id uuid,
  p_category_id uuid
)
returns boolean
language plpgsql
security definer
set search_path=''
as $$
declare
  v_actor uuid:=auth.uid();
  v_source public.local_dropship_products%rowtype;
begin
  if v_actor is null or not public.is_active_account()
    or not (
      public.current_app_role()='super_admin'::public.user_role
      or public.has_staff_permission('catalog.manage')
    ) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;

  if p_source_product_id is null or p_category_id is null
    or not exists(select 1 from public.categories where id=p_category_id and is_active) then
    raise exception 'An active platform category is required' using errcode='22023';
  end if;

  select * into v_source
  from public.local_dropship_products
  where id=p_source_product_id
  for update;
  if not found then
    raise exception 'Local supplier product was not found' using errcode='P0002';
  end if;

  if v_source.manual_category_id is distinct from p_category_id then
    update public.local_dropship_products
    set manual_category_id=p_category_id,updated_at=now()
    where id=p_source_product_id;

    insert into public.local_dropship_product_events(
      product_id,event_type,metadata,created_by
    ) values(
      p_source_product_id,'reviewed',
      jsonb_build_object(
        'category_source','manual',
        'previous_category_id',v_source.manual_category_id,
        'category_id',p_category_id
      ),
      v_actor
    );
  end if;

  return true;
end;
$$;

revoke all on function public.set_local_dropship_product_category(uuid,uuid) from public,anon;
grant execute on function public.set_local_dropship_product_category(uuid,uuid) to authenticated;

create or replace function public.trigger_sync_local_dropship_provider()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  perform public.sync_local_dropship_unified_store();
  return new;
end;
$$;

revoke all on function public.trigger_sync_local_dropship_provider() from public,anon,authenticated;

drop trigger if exists local_dropship_unified_store_provider_sync on public.local_dropship_providers;
create trigger local_dropship_unified_store_provider_sync
  after update of integration_status,customer_cod_supported
  on public.local_dropship_providers
  for each row
  execute function public.trigger_sync_local_dropship_provider();

select public.sync_local_dropship_unified_store();

notify pgrst,'reload schema';
commit;
