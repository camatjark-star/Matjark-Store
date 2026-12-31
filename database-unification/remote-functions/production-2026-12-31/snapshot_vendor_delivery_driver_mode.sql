CREATE OR REPLACE FUNCTION public.snapshot_vendor_delivery_driver_mode()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.fulfillment_type='global' then
    new.vendor_id:=null;
    new.local_store_id:=null;
    new.delivery_driver_type:='global';
    new.driver_id:=null;
    new.store_driver_id:=null;
  elsif new.vendor_id is not null and new.local_store_id is null then
    new.fulfillment_type:='local';
    select coalesce(v.delivery_driver_mode,'platform') into new.delivery_driver_type
      from public.vendors v where v.id=new.vendor_id;
    new.delivery_driver_type:=coalesce(new.delivery_driver_type,'platform');
  elsif new.vendor_id is null and new.local_store_id is not null then
    new.fulfillment_type:='local';
    new.delivery_driver_type:='platform';
    new.store_driver_id:=null;
  else
    raise exception 'Order catalog identity is invalid' using errcode='23514';
  end if;
  return new;
end;
$function$

