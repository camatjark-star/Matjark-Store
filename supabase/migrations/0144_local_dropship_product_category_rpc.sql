begin;

create or replace function public.set_local_dropship_product_category(
  p_source_product_id uuid,
  p_category_id uuid
)
returns uuid
language plpgsql
security definer
set search_path=''
as $$
declare
  v_actor uuid:=auth.uid();
  v_source public.local_dropship_products%rowtype;
  v_product_id uuid;
  v_store_id uuid;
begin
  if v_actor is null or not public.is_active_account()
    or not (
      public.current_app_role()='super_admin'::public.user_role
      or public.has_staff_permission('catalog.manage')
    )
  then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;

  if p_source_product_id is null or p_category_id is null then
    raise exception 'A source product and category are required' using errcode='22023';
  end if;

  select * into v_source
  from public.local_dropship_products
  where id=p_source_product_id
  for update;
  if not found then
    raise exception 'Local supplier product was not found' using errcode='P0002';
  end if;

  v_store_id:=public.ensure_local_category_store(p_category_id);

  v_product_id:=v_source.platform_product_id;
  if v_product_id is not null then
    if not exists(
      select 1
      from public.local_dropship_platform_store_products mapping
      where mapping.source_product_id=v_source.id
        and mapping.product_id=v_product_id
    ) then
      raise exception 'Local supplier product mapping is inconsistent' using errcode='23514';
    end if;

    update public.products
    set category_id=p_category_id,
        local_store_id=v_store_id,
        updated_at=now()
    where id=v_product_id
      and catalog_scope='local'
      and vendor_id is null;
    if not found then
      raise exception 'Central local product was not found' using errcode='P0002';
    end if;
  end if;

  update public.local_dropship_products
  set category_id=p_category_id,
      updated_at=now()
  where id=v_source.id;

  return v_store_id;
end;
$$;
revoke all on function public.set_local_dropship_product_category(uuid,uuid) from public,anon;
grant execute on function public.set_local_dropship_product_category(uuid,uuid) to authenticated;

commit;
