create or replace function public.admin_bulk_delete_products(
  p_product_ids uuid[] default null,
  p_delete_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_requested integer:=coalesce(cardinality(p_product_ids),0);
  v_total integer:=0;
  v_archived integer:=0;
  v_deleted integer:=0;
  v_missing integer:=0;
begin
  p_delete_all:=coalesce(p_delete_all,false);
  if auth.uid() is null or not public.has_staff_permission('catalog.manage') then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_delete_all and public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required for deleting all products' using errcode='42501';
  end if;
  if p_delete_all and v_requested>0 then
    raise exception 'Product ids cannot be combined with delete all' using errcode='22023';
  end if;
  if not p_delete_all and (
    v_requested=0 or v_requested>500 or array_position(p_product_ids,null) is not null
  ) then
    raise exception 'Select between 1 and 500 valid products' using errcode='22023';
  end if;

  if not p_delete_all then
    select count(distinct id)::integer into v_requested from unnest(p_product_ids) requested(id);
    select v_requested-count(distinct p.id)::integer into v_missing
    from unnest(p_product_ids) requested(id)
    left join public.products p on p.id=requested.id;
  end if;

  perform p.id
  from public.products p
  where p_delete_all or p.id=any(p_product_ids)
  order by p.id
  for update;
  get diagnostics v_total=row_count;

  select count(*)::integer into v_archived
  from public.products p
  where (p_delete_all or p.id=any(p_product_ids))
    and (
      exists(select 1 from public.order_items oi where oi.product_id=p.id)
      or exists(select 1 from public.coupons c where c.product_id=p.id)
    );

  update public.products p
  set is_available=false
  where (p_delete_all or p.id=any(p_product_ids))
    and (
      exists(select 1 from public.order_items oi where oi.product_id=p.id)
      or exists(select 1 from public.coupons c where c.product_id=p.id)
    )
    and p.is_available;

  delete from public.cart_items ci
  using public.products p
  where ci.product_id=p.id
    and (p_delete_all or p.id=any(p_product_ids))
    and not exists(select 1 from public.order_items oi where oi.product_id=p.id)
    and not exists(select 1 from public.coupons c where c.product_id=p.id);

  delete from public.products p
  where (p_delete_all or p.id=any(p_product_ids))
    and not exists(select 1 from public.order_items oi where oi.product_id=p.id)
    and not exists(select 1 from public.coupons c where c.product_id=p.id);
  get diagnostics v_deleted=row_count;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'admin_products_bulk_deleted','product',jsonb_build_object(
    'delete_all',p_delete_all,
    'requested_count',case when p_delete_all then v_total else v_requested end,
    'deleted_count',v_deleted,
    'archived_count',v_archived,
    'missing_count',v_missing
  ));

  return jsonb_build_object(
    'deleted_count',v_deleted,
    'archived_count',v_archived,
    'missing_count',v_missing
  );
end;
$$;
revoke all on function public.admin_bulk_delete_products(uuid[],boolean) from public,anon;
grant execute on function public.admin_bulk_delete_products(uuid[],boolean) to authenticated;

select pg_notify('pgrst','reload schema');
