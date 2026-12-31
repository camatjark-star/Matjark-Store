CREATE OR REPLACE FUNCTION public.get_platform_driver_manual_queue()
 RETURNS TABLE(order_id uuid, order_number text, vendor_id uuid, store_name text, city text, region text, created_at timestamp with time zone, driver_id uuid, dispatch_status text, attempt_count integer)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then
    raise exception 'Driver management permission required' using errcode='42501';
  end if;
  return query
    select o.id,o.order_number,o.vendor_id,
      coalesce(v.business_name,local_store.name->>'ar',local_store.name->>'en','منتجات محلية'),
      coalesce(v.city,a.city),v.region,o.created_at,o.driver_id,
      coalesce(d.status,'manual_required'),coalesce(d.attempt_count,0)
    from public.orders o
    left join public.vendors v on v.id=o.vendor_id
    left join public.local_category_stores local_store on local_store.id=o.local_store_id
    left join public.addresses a on a.id=o.address_id
    left join public.platform_delivery_dispatches d on d.order_id=o.id
    where o.delivery_driver_type='platform' and o.status in ('accepted','preparing','ready')
      and o.driver_id is null and o.admin_deleted_at is null
      and (d.order_id is null or d.status='manual_required')
    order by o.created_at asc limit 300;
end;
$function$

