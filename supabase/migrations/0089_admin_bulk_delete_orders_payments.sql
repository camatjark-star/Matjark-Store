create or replace function public.admin_bulk_delete_orders(
  p_order_ids uuid[] default null,
  p_delete_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_requested integer:=coalesce(cardinality(p_order_ids),0);
  v_missing integer:=0;
  v_deleted integer:=0;
  v_deleted_payments integer:=0;
  v_order_payment_count integer:=0;
  v_protected integer:=0;
  v_order_id uuid;
  v_result jsonb;
  v_status text;
begin
  p_delete_all:=coalesce(p_delete_all,false);
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_delete_all and v_requested>0 then
    raise exception 'Order ids cannot be combined with delete all' using errcode='22023';
  end if;
  if not p_delete_all and (
    v_requested=0 or v_requested>500 or array_position(p_order_ids,null) is not null
  ) then
    raise exception 'Select between 1 and 500 valid orders' using errcode='22023';
  end if;

  if not p_delete_all then
    select count(distinct id)::integer into v_requested from unnest(p_order_ids) requested(id);
    select v_requested-count(distinct o.id)::integer into v_missing
    from unnest(p_order_ids) requested(id)
    left join public.orders o on o.id=requested.id;
  end if;

  for v_order_id in
    select o.id
    from public.orders o
    where p_delete_all or o.id=any(p_order_ids)
    order by o.created_at desc,o.id
  loop
    perform o.id from public.orders o where o.id=v_order_id for update;
    select count(*)::integer into v_order_payment_count
    from public.payments p where p.order_id=v_order_id;
    v_result:=public.admin_delete_order(v_order_id);
    v_status:=v_result->>'status';
    if v_status='deleted' then
      v_deleted:=v_deleted+1;
      v_deleted_payments:=v_deleted_payments+v_order_payment_count;
    elsif v_status in ('financial','linked') then
      v_protected:=v_protected+1;
    elsif v_status='missing' then
      v_missing:=v_missing+1;
    else
      raise exception 'Unexpected order deletion status' using errcode='P0001';
    end if;
  end loop;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'admin_orders_bulk_deleted','order',jsonb_build_object(
    'delete_all',p_delete_all,
    'requested_count',case when p_delete_all then v_deleted+v_protected else v_requested end,
    'deleted_count',v_deleted,
    'deleted_payment_count',v_deleted_payments,
    'protected_count',v_protected,
    'missing_count',v_missing
  ));

  return jsonb_build_object(
    'deleted_count',v_deleted,
    'deleted_payment_count',v_deleted_payments,
    'protected_count',v_protected,
    'missing_count',v_missing
  );
end;
$$;
revoke all on function public.admin_bulk_delete_orders(uuid[],boolean) from public,anon;
grant execute on function public.admin_bulk_delete_orders(uuid[],boolean) to authenticated;

create or replace function public.admin_bulk_delete_payments(
  p_payment_ids uuid[] default null,
  p_delete_all boolean default false
)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_requested integer:=coalesce(cardinality(p_payment_ids),0);
  v_missing integer:=0;
  v_order_ids uuid[];
  v_result jsonb;
begin
  p_delete_all:=coalesce(p_delete_all,false);
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_delete_all and v_requested>0 then
    raise exception 'Payment ids cannot be combined with delete all' using errcode='22023';
  end if;
  if not p_delete_all and (
    v_requested=0 or v_requested>500 or array_position(p_payment_ids,null) is not null
  ) then
    raise exception 'Select between 1 and 500 valid payments' using errcode='22023';
  end if;

  if not p_delete_all then
    select count(distinct id)::integer into v_requested from unnest(p_payment_ids) requested(id);
    select v_requested-count(distinct p.id)::integer into v_missing
    from unnest(p_payment_ids) requested(id)
    left join public.payments p on p.id=requested.id;
  end if;

  select coalesce(array_agg(distinct p.order_id),'{}'::uuid[])
  into v_order_ids
  from public.payments p
  where p_delete_all or p.id=any(p_payment_ids);

  if cardinality(v_order_ids)=0 then
    v_result:=jsonb_build_object('deleted_count',0,'deleted_payment_count',0,'protected_count',0,'missing_count',v_missing);
  else
    v_result:=public.admin_bulk_delete_orders(v_order_ids,false);
    v_result:=jsonb_set(v_result,'{missing_count}',
      to_jsonb(coalesce((v_result->>'missing_count')::integer,0)+v_missing),true);
  end if;

  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'admin_payments_bulk_deleted','payment',jsonb_build_object(
    'delete_all',p_delete_all,
    'requested_count',case when p_delete_all then cardinality(v_order_ids) else v_requested end,
    'deleted_payment_count',coalesce((v_result->>'deleted_payment_count')::integer,0),
    'protected_order_count',coalesce((v_result->>'protected_count')::integer,0),
    'missing_count',coalesce((v_result->>'missing_count')::integer,0)
  ));

  return v_result;
end;
$$;
revoke all on function public.admin_bulk_delete_payments(uuid[],boolean) from public,anon;
grant execute on function public.admin_bulk_delete_payments(uuid[],boolean) to authenticated;

select pg_notify('pgrst','reload schema');
