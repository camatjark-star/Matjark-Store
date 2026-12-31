CREATE OR REPLACE FUNCTION public.ensure_local_category_store(p_category_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_root_id uuid;
  v_category public.categories%rowtype;
  v_store_id uuid;
  v_slug text;
begin
  v_root_id:=public.global_root_category_id(p_category_id);
  if v_root_id is null or v_root_id is distinct from p_category_id then
    raise exception 'Local product category must be an active main category' using errcode='23514';
  end if;

  select * into v_category
  from public.categories
  where id=v_root_id and is_active;
  if not found then
    raise exception 'Local product main category was not found' using errcode='23514';
  end if;

  v_slug:='local-'||coalesce(
    nullif(left(regexp_replace(lower(coalesce(v_category.slug,'')),'[^a-z0-9-]+','-','g'),48),''),
    'category'
  )||'-'||left(replace(v_root_id::text,'-',''),10);

  insert into public.local_category_stores(category_id,store_slug,name,image_url,description,status)
  values(
    v_root_id,
    v_slug,
    jsonb_build_object('ar','منتجات محلية','en','Local Products'),
    v_category.image_url,
    jsonb_build_object(
      'ar','منتجات الموردين المحليين المعتمدة في تصنيف '||coalesce(v_category.name->>'ar',''),
      'en','Approved local supplier products in '||coalesce(v_category.name->>'en','')
    ),
    'active'
  )
  on conflict(category_id) do update set updated_at=now()
  returning id into v_store_id;

  return v_store_id;
end;
$function$

