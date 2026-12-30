alter table public.product_import_jobs
  add column if not exists idempotency_hash text;

create unique index if not exists product_import_jobs_vendor_idempotency_key
  on public.product_import_jobs(vendor_id,idempotency_hash)
  where idempotency_hash is not null;

create or replace function public.import_product_catalog(
  p_vendor_id uuid,
  p_rows jsonb,
  p_mode text,
  p_source_name text,
  p_idempotency_key text default null
)
returns table(imported_count integer, skipped_count integer, updated_count integer, category_count integer, job_id uuid)
language plpgsql
security definer
set search_path=''
as $$
declare
  caller uuid := auth.uid();
  item jsonb;
  item_name text;
  item_price numeric;
  item_stock integer;
  item_barcode text;
  item_sku text;
  platform_category uuid;
  internal_category uuid;
  category_name text;
  category_key text;
  existing_category uuid;
  existing_product uuid;
  existing_job public.product_import_jobs%rowtype;
  inserted integer := 0;
  skipped integer := 0;
  updated integer := 0;
  created_categories integer := 0;
  seen_codes jsonb := '{}'::jsonb;
  price_options jsonb;
  stock_missing boolean;
  specs jsonb;
  job uuid;
begin
  if caller is null then
    raise exception 'Authentication required' using errcode='42501';
  end if;
  if not (
    public.is_admin()
    or exists (
      select 1 from public.vendors v
      where v.id=p_vendor_id and v.owner_id=caller and v.status='approved'
    )
  ) then
    raise exception 'Store access required' using errcode='42501';
  end if;

  if not exists (select 1 from public.vendors v where v.id=p_vendor_id and v.status='approved') then
    raise exception 'Store unavailable' using errcode='P0002';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) < 1 then
    raise exception 'Invalid import rows' using errcode='22023';
  end if;
  if p_mode not in ('skip','update') then
    raise exception 'Invalid duplicate handling mode' using errcode='22023';
  end if;

  if nullif(btrim(coalesce(p_idempotency_key,'')), '') is not null then
    select j.* into existing_job
    from public.product_import_jobs j
    where j.vendor_id=p_vendor_id and j.idempotency_hash=p_idempotency_key
    limit 1;
    if found then
      return query select
        existing_job.imported_count,
        existing_job.skipped_count,
        existing_job.updated_count,
        0,
        existing_job.id;
      return;
    end if;
  end if;

  for item in select value from jsonb_array_elements(p_rows) loop
    item_name := btrim(coalesce(item->>'name',''));
    if item_name='' or length(item_name)>160 then
      raise exception 'A selected product name is invalid' using errcode='22023';
    end if;
    if coalesce(item->>'price','') !~ '^\d{1,10}(\.\d{1,2})?$'
       or (item->>'price')::numeric <= 0 then
      raise exception 'A selected product price is invalid' using errcode='22023';
    end if;
    item_price := (item->>'price')::numeric;

    if coalesce(item->>'stock_quantity','')='' or item->>'stock_quantity_missing'='true' then
      item_stock := 0;
      stock_missing := true;
    elsif item->>'stock_quantity' ~ '^\d{1,9}$' then
      item_stock := (item->>'stock_quantity')::integer;
      stock_missing := false;
    else
      item_stock := 0;
      stock_missing := true;
    end if;

    item_barcode := nullif(btrim(item->>'barcode'),'');
    item_sku := nullif(btrim(item->>'sku'),'');
    if (item_barcode is not null and length(item_barcode)>80)
       or (item_sku is not null and length(item_sku)>80) then
      raise exception 'Product code is too long' using errcode='22023';
    end if;

    internal_category := nullif(item->>'vendor_category_id','')::uuid;
    category_name := btrim(coalesce(item->>'category_name',item->>'category',''));
    if internal_category is not null then
      select c.id into existing_category
      from public.vendor_product_categories c
      where c.id=internal_category and c.vendor_id=p_vendor_id and c.is_active;
      if not found then
        internal_category := null;
      end if;
    end if;

    if internal_category is null and category_name<>'' then
      category_key := lower(regexp_replace(
        regexp_replace(category_name, '[[:space:]_-]+', ' ', 'g'),
        '[[:punct:]]', '', 'g'
      ));
      category_key := regexp_replace(category_key, '[ًٌٍَُِْـ]', '', 'g');
      category_key := btrim(category_key);
      select c.id into existing_category
      from public.vendor_product_categories c
      where c.vendor_id=p_vendor_id
        and c.is_active
        and lower(regexp_replace(
          regexp_replace(
            regexp_replace(coalesce(c.name->>'ar',c.name->>'en',''), '[[:space:]_-]+', ' ', 'g'),
            '[[:punct:]]', '', 'g'
          ),
          '[ًٌٍَُِْـ]', '', 'g'
        )) = category_key
      order by c.created_at
      limit 1;
      if found then
        internal_category := existing_category;
      else
        insert into public.vendor_product_categories(vendor_id,name,sort_order,is_active)
        values(p_vendor_id,jsonb_build_object('ar',category_name,'en',category_name),created_categories,true)
        returning id into internal_category;
        created_categories := created_categories + 1;
      end if;
    end if;
    if internal_category is null then
      raise exception 'A store category could not be determined' using errcode='22023';
    end if;

    platform_category := nullif(item->>'category_id','')::uuid;
    if platform_category is not null
       and not exists (
         select 1 from public.vendor_categories vc
         join public.categories c on c.id=vc.category_id
         where vc.vendor_id=p_vendor_id and c.id=platform_category and c.is_active
       ) then
      platform_category := null;
    end if;

    if item_barcode is not null or item_sku is not null then
      select p.id into existing_product
      from public.products p
      where p.vendor_id=p_vendor_id
        and ((item_barcode is not null and p.barcode=item_barcode)
          or (item_sku is not null and p.sku=item_sku))
      limit 1 for update;
    else
      existing_product := null;
    end if;

    price_options := '[]'::jsonb;
    if item->'price_options' is not null and jsonb_typeof(item->'price_options')='array' then
      price_options := item->'price_options';
    elsif item->>'price' <> '' then
      price_options := jsonb_build_array((item->>'price')::numeric);
    end if;

    specs := '{}'::jsonb;
    if item->>'specifications_json' <> '' then
      begin
        specs := (item->>'specifications_json')::jsonb;
      exception when others then
        specs := '{}'::jsonb;
      end;
    end if;
    specs := specs || jsonb_strip_nulls(jsonb_build_object(
      'brand',nullif(item->>'brand',''),
      'unit',nullif(item->>'unit',''),
      'cost',nullif(item->>'cost',''),
      'price_options',price_options,
      'stock_quantity_missing',stock_missing
    ));

    if existing_product is not null then
      if p_mode='skip' then
        skipped := skipped + 1;
      else
        update public.products set
          name=jsonb_build_object('ar',item_name,'en',item_name),
          description=jsonb_build_object('ar',left(coalesce(item->>'description',''),4000),'en',left(coalesce(item->>'description',''),4000)),
          price=item_price,
          stock_quantity=item_stock,
          barcode=item_barcode,
          sku=item_sku,
          category_id=platform_category,
          vendor_product_category_id=internal_category,
          specifications=coalesce(specifications,'{}'::jsonb) || specs,
          is_available=case when item->>'is_available'='false' then false else true end,
          is_featured=case when item->>'is_featured'='true' then true else false end
        where id=existing_product and vendor_id=p_vendor_id;
        updated := updated + 1;
      end if;
    else
      insert into public.products(
        vendor_id,category_id,vendor_product_category_id,name,description,
        price,stock_quantity,barcode,sku,slug,specifications,is_available,is_featured
      )
      values(
        p_vendor_id,platform_category,internal_category,
        jsonb_build_object('ar',item_name,'en',item_name),
        jsonb_build_object('ar',left(coalesce(item->>'description',''),4000),'en',left(coalesce(item->>'description',''),4000)),
        item_price,item_stock,item_barcode,item_sku,
        'import-'||replace(gen_random_uuid()::text,'-',''),
        specs,
        case when item->>'is_available'='false' then false else true end,
        case when item->>'is_featured'='true' then true else false end
      );
      inserted := inserted + 1;
    end if;
  end loop;

  insert into public.product_import_jobs(
    vendor_id,actor_id,source_name,imported_count,skipped_count,updated_count,idempotency_hash
  )
  values(
    p_vendor_id,caller,
    coalesce(nullif(left(regexp_replace(coalesce(p_source_name,'products.xlsx'),'[^[:alnum:]_. -]','','g'),180),''),'products.xlsx'),
    inserted,skipped,updated,
    nullif(btrim(coalesce(p_idempotency_key,'')), '')
  )
  returning id into job;

  return query select inserted,skipped,updated,created_categories,job;
end;
$$;

revoke all on function public.import_product_catalog(uuid,jsonb,text,text,text) from public,anon;
grant execute on function public.import_product_catalog(uuid,jsonb,text,text,text) to authenticated;
