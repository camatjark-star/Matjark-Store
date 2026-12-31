CREATE OR REPLACE FUNCTION public.respond_to_platform_driver_offer(p_offer_id uuid, p_decision text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order_id uuid;
  v_order public.orders%rowtype;
  v_offer public.driver_delivery_offers%rowtype;
  v_driver public.driver_profiles%rowtype;
  v_vendor public.vendors%rowtype;
  v_delivery_city text;
  v_version integer;
begin
  if auth.uid() is null or not public.is_active_account() or public.current_app_role()<>'driver'::public.user_role
    or p_decision not in ('accept','decline') then
    raise exception 'Active platform driver account required' using errcode='42501';
  end if;
  select offer.order_id into v_order_id from public.driver_delivery_offers offer
    where offer.id=p_offer_id and offer.driver_id=auth.uid();
  if v_order_id is null then raise exception 'Delivery offer not found' using errcode='P0002'; end if;
  select * into v_order from public.orders where id=v_order_id for update;
  select * into v_offer from public.driver_delivery_offers where id=p_offer_id and driver_id=auth.uid() for update;
  if not found or v_offer.status<>'offered' then raise exception 'Delivery offer is no longer active' using errcode='P0002'; end if;
  if v_offer.expires_at<=now() then
    update public.driver_delivery_offers set status='expired',responded_at=now(),response_note='timeout' where id=p_offer_id;
    insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,metadata)
      values(v_order_id,'platform','driver_offer_expired',auth.uid(),jsonb_build_object('offer_id',p_offer_id,'source','driver_response'));
    update public.platform_delivery_dispatches set status='searching',current_offer_id=null,updated_at=now() where order_id=v_order_id;
    perform public.advance_platform_driver_dispatch(v_order_id);
    return null;
  end if;
  select * into v_driver from public.driver_profiles where user_id=auth.uid() and driver_type='platform' for update;
  if not found or v_driver.availability_status<>'available' or v_driver.last_seen_at<=now()-interval '2 minutes'
    or v_order.driver_id is not null or v_order.delivery_driver_type<>'platform'
    or v_order.status in ('cancelled','delivered','refunded') then
    update public.driver_delivery_offers set status='declined',responded_at=now(),response_note='driver_or_order_unavailable' where id=p_offer_id;
    insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,metadata)
      values(v_order_id,'platform','driver_declined',auth.uid(),jsonb_build_object('offer_id',p_offer_id,'reason','unavailable'));
    update public.platform_delivery_dispatches set status='searching',current_offer_id=null,updated_at=now() where order_id=v_order_id;
    perform public.advance_platform_driver_dispatch(v_order_id);
    return null;
  end if;
  if p_decision='decline' then
    update public.driver_delivery_offers set status='declined',responded_at=now(),response_note='driver_declined' where id=p_offer_id;
    insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,metadata)
      values(v_order_id,'platform','driver_declined',auth.uid(),jsonb_build_object('offer_id',p_offer_id));
    update public.platform_delivery_dispatches set status='searching',current_offer_id=null,updated_at=now() where order_id=v_order_id;
    perform public.advance_platform_driver_dispatch(v_order_id);
    return v_order_id;
  end if;
  select * into v_vendor from public.vendors where id=v_order.vendor_id;
  select a.city into v_delivery_city from public.addresses a where a.id=v_order.address_id;
  if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (
        lower(btrim(coalesce(nullif(v_vendor.city,''),v_delivery_city))),
        lower(btrim(coalesce(nullif(v_vendor.region,''),v_delivery_city)))))
    or exists(select 1 from public.orders active where active.driver_id=auth.uid()
      and active.id<>v_order_id and active.status not in ('delivered','cancelled','refunded')) then
    update public.driver_delivery_offers set status='declined',responded_at=now(),response_note='driver_busy_or_area_mismatch' where id=p_offer_id;
    insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,metadata)
      values(v_order_id,'platform','driver_declined',auth.uid(),jsonb_build_object('offer_id',p_offer_id,'reason','unavailable'));
    update public.platform_delivery_dispatches set status='searching',current_offer_id=null,updated_at=now() where order_id=v_order_id;
    perform public.advance_platform_driver_dispatch(v_order_id);
    return null;
  end if;
  perform set_config('matjark.driver_assignment_rpc','on',true);
  update public.orders set driver_id=auth.uid(),store_driver_id=null,
    driver_assignment_version=driver_assignment_version+1,driver_assigned_at=now(),
    driver_pickup_confirmed_at=null,driver_delivery_completed_at=null
    where id=v_order_id returning driver_assignment_version into v_version;
  update public.driver_delivery_offers set status='accepted',responded_at=now(),response_note=null where id=p_offer_id;
  update public.platform_delivery_dispatches set status='assigned',current_offer_id=p_offer_id,updated_at=now() where order_id=v_order_id;
  insert into public.driver_assignment_history(order_id,previous_driver_id,new_driver_id,actor_id,assignment_version)
    values(v_order_id,null,auth.uid(),auth.uid(),v_version);
  insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,actor_id,metadata)
    values(v_order_id,'platform','driver_accepted',auth.uid(),auth.uid(),jsonb_build_object('offer_id',p_offer_id,'assignment_version',v_version));
  insert into public.notifications(user_id,vendor_id,order_id,title,body,category,recipient_role,dedupe_key,data)
    select o.customer_id,o.vendor_id,o.id,jsonb_build_object('ar','قبل سائق المنصة طلبك','en','A platform driver accepted your order'),
      jsonb_build_object('ar','تم إسناد طلبك إلى سائق المنصة.','en','Your order has been assigned to a platform driver.'),
      'order_updates','customer'::public.user_role,'platform-driver-accepted:'||o.id::text||':'||v_version::text,
      jsonb_build_object('order_id',o.id,'href','/orders/'||o.id::text) from public.orders o where o.id=v_order_id
    on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'platform_driver_offer_accepted','order',v_order_id,jsonb_build_object('offer_id',p_offer_id,'assignment_version',v_version));
  return v_order_id;
end;
$function$

