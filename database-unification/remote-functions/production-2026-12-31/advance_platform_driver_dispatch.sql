CREATE OR REPLACE FUNCTION public.advance_platform_driver_dispatch(p_order_id uuid)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order public.orders%rowtype;
  v_vendor public.vendors%rowtype;
  v_delivery_city text;
  v_driver public.driver_profiles%rowtype;
  v_dispatch public.platform_delivery_dispatches%rowtype;
  v_offer_id uuid;
  v_timeout integer;
  v_was_manual boolean;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.delivery_driver_type<>'platform' or v_order.status in ('cancelled','delivered','refunded') then return 'cancelled'; end if;
  if v_order.status not in ('accepted','preparing','ready') then return 'not_confirmed'; end if;
  if v_order.driver_id is not null then return 'assigned'; end if;
  insert into public.platform_delivery_dispatches(order_id,status) values(p_order_id,'searching') on conflict(order_id) do nothing;
  select * into v_dispatch from public.platform_delivery_dispatches where order_id=p_order_id for update;
  if v_dispatch.status in ('offered','assigned','cancelled') then return v_dispatch.status; end if;
  select * into v_vendor from public.vendors where id=v_order.vendor_id;
  select a.city into v_delivery_city from public.addresses a where a.id=v_order.address_id;
  v_timeout:=coalesce((select nullif(value#>>'{}','')::integer from public.app_settings
    where key='delivery.platform_offer_timeout_seconds'),45);
  v_timeout:=greatest(15,least(180,v_timeout));

  select d.* into v_driver from public.driver_profiles d join public.profiles p on p.id=d.user_id
    where d.driver_type='platform' and d.availability_status='available' and d.last_seen_at>now()-interval '2 minutes'
      and p.role='driver'::public.user_role and p.is_active
      and exists(select 1 from unnest(d.work_areas) a where lower(btrim(a)) in (
        lower(btrim(coalesce(nullif(v_vendor.city,''),v_delivery_city))),
        lower(btrim(coalesce(nullif(v_vendor.region,''),v_delivery_city)))))
      and not exists(select 1 from public.orders active where active.driver_id=d.user_id and active.status not in ('delivered','cancelled','refunded'))
      and not exists(select 1 from public.driver_delivery_offers existing where existing.driver_id=d.user_id and existing.status='offered')
      and not exists(select 1 from public.driver_delivery_offers prior where prior.order_id=p_order_id and prior.driver_id=d.user_id)
    order by d.last_seen_at desc,d.user_id limit 1 for update of d skip locked;
  if v_driver.user_id is null then
    v_was_manual:=v_dispatch.status='manual_required';
    update public.platform_delivery_dispatches set status='manual_required',current_offer_id=null,updated_at=now() where order_id=p_order_id;
    if not v_was_manual then
      insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,metadata)
        values(p_order_id,'platform','no_driver_available',jsonb_build_object('attempt_count',v_dispatch.attempt_count));
      insert into public.notifications(user_id,title,body,category,recipient_role,required_permission,dedupe_key,data)
        select p.id,jsonb_build_object('ar','طلب توصيل يحتاج تدخلاً','en','Delivery needs manual assignment'),
          jsonb_build_object('ar','لم يقبل سائق المنصة الطلب أو لا يوجد سائق متاح. افتح قائمة الإسناد اليدوي.','en','No platform driver is available. Review the manual dispatch queue.'),
          'admin_system','admin'::public.user_role,'drivers.manage','driver-dispatch-manual:'||p_order_id::text,
          jsonb_build_object('order_id',p_order_id,'href','/admin/drivers')
          from public.profiles p where p.role in ('admin'::public.user_role,'super_admin'::public.user_role) and p.is_active
            and public.has_staff_permission_for_profile(p.id,'drivers.manage')
          on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
    end if;
    return 'manual_required';
  end if;

  insert into public.driver_delivery_offers(order_id,driver_id,offer_number,expires_at)
    values(p_order_id,v_driver.user_id,v_dispatch.attempt_count+1,now()+make_interval(secs=>v_timeout))
    returning id into v_offer_id;
  update public.platform_delivery_dispatches set status='offered',current_offer_id=v_offer_id,
    attempt_count=attempt_count+1,updated_at=now() where order_id=p_order_id;
  update public.orders set driver_dispatch_version=driver_dispatch_version+1 where id=p_order_id;
  insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,metadata)
    values(p_order_id,'platform','driver_offered',v_driver.user_id,
      jsonb_build_object('offer_id',v_offer_id,'offer_number',v_dispatch.attempt_count+1,'expires_at',now()+make_interval(secs=>v_timeout)));
  insert into public.notifications(user_id,order_id,title,body,category,recipient_role,dedupe_key,data)
    values(v_driver.user_id,p_order_id,jsonb_build_object('ar','طلب توصيل جديد','en','New delivery offer'),
      jsonb_build_object('ar','لديك '||v_timeout::text||' ثانية لقبول طلب التوصيل أو رفضه. افتح عروض التوصيل للتفاصيل.',
        'en','You have '||v_timeout::text||' seconds to accept or decline this delivery.'),
      'order_updates','driver'::public.user_role,'platform-driver-offer:'||v_offer_id::text,
      jsonb_build_object('offer_id',v_offer_id,'order_id',p_order_id,'href','/driver/offers'))
    on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  return 'offered';
end;
$function$

