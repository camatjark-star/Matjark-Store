CREATE OR REPLACE FUNCTION public.get_my_platform_driver_offers()
 RETURNS TABLE(offer_id uuid, order_id uuid, order_number text, store_name text, pickup_city text, pickup_region text, delivery_city text, expires_at timestamp with time zone, offered_at timestamp with time zone)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_active_account() or public.current_app_role()<>'driver'::public.user_role
    or not exists(select 1 from public.driver_profiles d where d.user_id=auth.uid() and d.driver_type='platform') then
    raise exception 'Platform driver account required' using errcode='42501';
  end if;
  return query
    select offer.id,o.id,o.order_number,
      coalesce(v.business_name,local_store.name->>'ar',local_store.name->>'en','منتجات محلية'),
      coalesce(v.city,a.city),v.region,a.city,offer.expires_at,offer.offered_at
    from public.driver_delivery_offers offer
    join public.orders o on o.id=offer.order_id
    left join public.vendors v on v.id=o.vendor_id
    left join public.local_category_stores local_store on local_store.id=o.local_store_id
    left join public.addresses a on a.id=o.address_id
    where offer.driver_id=auth.uid() and offer.status='offered' and offer.expires_at>now()
      and o.delivery_driver_type='platform' and o.driver_id is null
      and o.status not in ('cancelled','delivered','refunded')
    order by offer.expires_at asc;
end;
$function$

