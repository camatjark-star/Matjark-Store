-- Store scoped, atomic product import audit trail and importer RPC.
create table if not exists public.product_import_jobs (
  id uuid primary key default gen_random_uuid(), vendor_id uuid not null references public.vendors(id) on delete cascade,
  actor_id uuid not null references public.profiles(id) on delete restrict,
  source_name text not null check (length(source_name) between 1 and 180),
  imported_count integer not null default 0 check (imported_count >= 0),
  skipped_count integer not null default 0 check (skipped_count >= 0),
  updated_count integer not null default 0 check (updated_count >= 0),
  created_at timestamptz not null default now()
);
alter table public.product_import_jobs enable row level security;
revoke all on public.product_import_jobs from public,anon;
grant select on public.product_import_jobs to authenticated;
drop policy if exists product_import_jobs_owner_read on public.product_import_jobs;
create policy product_import_jobs_owner_read on public.product_import_jobs for select to authenticated
  using (public.owns_vendor(vendor_id));
create or replace function public.import_vendor_products(p_rows jsonb,p_mode text,p_source_name text)
returns table(imported_count integer, skipped_count integer, updated_count integer, job_id uuid)
language plpgsql security definer set search_path='' as $$
declare
  caller uuid := auth.uid(); vendor uuid; item jsonb; product_name text; product_price numeric; product_stock integer;
  product_barcode text; product_sku text; platform_category uuid; internal_category uuid;
  existing_id uuid; inserted integer:=0; skipped integer:=0; updated integer:=0; job uuid;
  seen_codes text[] := array[]::text[];
begin
  select v.id into vendor from public.vendors v join public.profiles p on p.id=v.owner_id
  where v.owner_id=caller and v.status='approved' and p.is_active and p.role='vendor'::public.user_role;
  if vendor is null then raise exception 'Approved merchant account required' using errcode='42501'; end if;
  if jsonb_typeof(p_rows)<>'array' or jsonb_array_length(p_rows)<1 or jsonb_array_length(p_rows)>500 then raise exception 'Invalid import rows' using errcode='22023'; end if;
  if p_mode not in ('skip','update') then raise exception 'Invalid duplicate handling mode' using errcode='22023'; end if;
  for item in select value from jsonb_array_elements(p_rows) loop
    product_name:=btrim(coalesce(item->>'name',''));
    if product_name='' or length(product_name)>160 then raise exception 'A selected product name is invalid' using errcode='22023'; end if;
    if coalesce(item->>'price','') !~ '^\d{1,10}(\.\d{1,2})?$' then raise exception 'A selected product price is invalid' using errcode='22023'; end if;
    product_price:=(item->>'price')::numeric;
    if product_price<=0 then raise exception 'Product price must be positive' using errcode='22023'; end if;
    if coalesce(item->>'stock_quantity','') !~ '^\d{1,9}$' then raise exception 'A selected product quantity is invalid' using errcode='22023'; end if;
    product_stock:=(item->>'stock_quantity')::integer;
    product_barcode:=nullif(btrim(item->>'barcode'),''); product_sku:=nullif(btrim(item->>'sku'),'');
    if length(coalesce(product_barcode,''))>80 or length(coalesce(product_sku,''))>80 then raise exception 'Product code is too long' using errcode='22023'; end if;
    if product_barcode is not null and ('barcode:'||product_barcode)=any(seen_codes) then raise exception 'Duplicate barcode within import' using errcode='23505'; end if;
    if product_sku is not null and ('sku:'||product_sku)=any(seen_codes) then raise exception 'Duplicate SKU within import' using errcode='23505'; end if;
    if product_barcode is not null then seen_codes:=array_append(seen_codes,'barcode:'||product_barcode); end if;
    if product_sku is not null then seen_codes:=array_append(seen_codes,'sku:'||product_sku); end if;
    platform_category:=nullif(item->>'category_id','')::uuid; internal_category:=nullif(item->>'vendor_product_category_id','')::uuid;
    if platform_category is null then raise exception 'An active platform category assigned to this store is required' using errcode='22023'; end if;
    if internal_category is not null and not exists(select 1 from public.vendor_product_categories c where c.id=internal_category and c.vendor_id=vendor and c.is_active) then
      raise exception 'Category does not belong to this store' using errcode='42501';
    end if;
    if platform_category is not null and not exists(select 1 from public.vendor_categories vc join public.categories c on c.id=vc.category_id where vc.vendor_id=vendor and c.id=platform_category and c.is_active) then
      raise exception 'Category is not assigned to this store' using errcode='42501';
    end if;
    select p.id into existing_id from public.products p where p.vendor_id=vendor and
      ((product_barcode is not null and p.barcode=product_barcode) or (product_sku is not null and p.sku=product_sku)) limit 1 for update;
    if existing_id is not null then
      if p_mode='update' then
        update public.products set name=jsonb_build_object('ar',product_name,'en',product_name),
          description=jsonb_build_object('ar',left(coalesce(item->>'description',''),4000),'en',left(coalesce(item->>'description',''),4000)),
          price=product_price,stock_quantity=product_stock,barcode=product_barcode,sku=product_sku,
          category_id=platform_category,vendor_product_category_id=internal_category,
          specifications=coalesce(specifications,'{}'::jsonb)||jsonb_strip_nulls(jsonb_build_object('brand',nullif(item->>'brand',''),'unit',nullif(item->>'unit',''),'cost',nullif(item->>'cost','')))
        where id=existing_id and vendor_id=vendor;
        updated:=updated+1;
      else skipped:=skipped+1; end if;
    else
      insert into public.products(vendor_id,category_id,vendor_product_category_id,name,description,price,stock_quantity,barcode,sku,slug,specifications)
      values(vendor,platform_category,internal_category,jsonb_build_object('ar',product_name,'en',product_name),
        jsonb_build_object('ar',left(coalesce(item->>'description',''),4000),'en',left(coalesce(item->>'description',''),4000)),
        product_price,product_stock,product_barcode,product_sku,
        'import-'||replace(gen_random_uuid()::text,'-',''),
        jsonb_strip_nulls(jsonb_build_object('brand',nullif(item->>'brand',''),'unit',nullif(item->>'unit',''),'cost',nullif(item->>'cost',''))));
      inserted:=inserted+1;
    end if;
    existing_id:=null;
  end loop;
  insert into public.product_import_jobs(vendor_id,actor_id,source_name,imported_count,skipped_count,updated_count)
  values(vendor,caller,left(regexp_replace(coalesce(p_source_name,'products.pdf'),'[^[:alnum:]_. -]','','g'),180),inserted,skipped,updated)
  returning id into job;
  return query select inserted,skipped,updated,job;
end $$;
revoke all on function public.import_vendor_products(jsonb,text,text) from public,anon;
grant execute on function public.import_vendor_products(jsonb,text,text) to authenticated;
