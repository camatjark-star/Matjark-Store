CREATE OR REPLACE FUNCTION public.assign_order_driver(p_order_id uuid, p_driver_id uuid DEFAULT NULL::uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v_order public.orders%rowtype; v_vendor public.vendors%rowtype; v_delivery_city text; v_driver public.driver_profiles%rowtype; v_old_driver uuid; v_version integer;
begin
  if auth.uid() is null or not public.is_active_account() or not public.has_staff_permission('drivers.manage') then
    raise exception 'Driver management permission required' using errcode='42501';
  end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.delivery_driver_type<>'platform' or v_order.admin_deleted_at is not null
     or v_order.status in ('cancelled','delivered','refunded','out_for_delivery') then
    raise exception 'Order is not eligible for platform driver assignment' using errcode='P0002';
  end if;
  v_old_driver:=v_order.driver_id;
  if v_old_driver is not distinct from p_driver_id then return true; end if;
  if p_driver_id is not null then
    select * into v_driver from public.driver_profiles d where d.user_id=p_driver_id and d.driver_type='platform' for update;
    if not found or not exists(select 1 from public.profiles p where p.id=p_driver_id and p.role='driver'::public.user_role and p.is_active)
      or v_driver.availability_status<>'available' or v_driver.last_seen_at<=now()-interval '2 minutes' then
      raise exception 'Platform driver is inactive or unavailable' using errcode='42501';
    end if;
    select * into v_vendor from public.vendors where id=v_order.vendor_id;
    select a.city into v_delivery_city from public.addresses a where a.id=v_order.address_id;
    if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (
        lower(btrim(coalesce(nullif(v_vendor.city,''),v_delivery_city))),
        lower(btrim(coalesce(nullif(v_vendor.region,''),v_delivery_city))))) then
      raise exception 'Platform driver does not cover this store area' using errcode='42501';
    end if;
    if exists(select 1 from public.orders o where o.driver_id=p_driver_id and o.id<>p_order_id
      and o.status not in ('delivered','cancelled','refunded')) or
      exists(select 1 from public.driver_delivery_offers f where f.driver_id=p_driver_id and f.status='offered' and f.order_id<>p_order_id) then
      raise exception 'Platform driver already has an active delivery or offer' using errcode='23505';
    end if;
  end if;
  perform set_config('matjark.driver_assignment_rpc','on',true);
  update public.orders set driver_id=p_driver_id,store_driver_id=null,driver_assignment_version=driver_assignment_version+1,
    driver_assigned_at=case when p_driver_id is null then null else now() end,
    driver_pickup_confirmed_at=null,driver_delivery_completed_at=null
    where id=p_order_id returning driver_assignment_version into v_version;
  update public.driver_delivery_offers set status='cancelled',responded_at=now(),response_note='admin_manual_assignment'
    where order_id=p_order_id and status='offered';
  insert into public.driver_assignment_history(order_id,previous_driver_id,new_driver_id,actor_id,assignment_version)
    values(p_order_id,v_old_driver,p_driver_id,auth.uid(),v_version);
  insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,actor_id,metadata)
    values(p_order_id,'platform','admin_assigned',p_driver_id,auth.uid(),
      jsonb_build_object('previous_driver_id',v_old_driver,'assignment_version',v_version));
  insert into public.platform_delivery_dispatches(order_id,status,attempt_count)
    values(p_order_id,case when p_driver_id is null then 'manual_required' else 'assigned' end,0)
    on conflict(order_id) do update set status=excluded.status,current_offer_id=null,updated_at=now();
  if p_driver_id is not null then
    insert into public.notifications(user_id,order_id,title,body,category,recipient_role,dedupe_key,data)
      values(p_driver_id,p_order_id,jsonb_build_object('ar','أُسند إليك طلب توصيل','en','A delivery was assigned to you'),
        jsonb_build_object('ar','عيّنتك الإدارة يدويًا لتوصيل الطلب.','en','An administrator manually assigned this delivery to you.'),
        'order_updates','driver'::public.user_role,'platform-driver-manual:'||p_order_id::text||':'||v_version::text,
        jsonb_build_object('order_id',p_order_id,'href','/driver/orders/'||p_order_id::text))
      on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'platform_driver_admin_assignment','order',p_order_id,
      jsonb_build_object('old_driver_id',v_old_driver,'new_driver_id',p_driver_id,'assignment_version',v_version));
  return true;
end;
$function$

