-- The notification trigger also fires for UPDATE statements that write the same status.
-- Do not fan out duplicate messages for an unchanged order state.
create or replace function public.notify_order_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  status_ar text;
  title_ar text;
  owner_id uuid;
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then
    return new;
  end if;

  select v.owner_id into owner_id from public.vendors v where v.id = new.vendor_id;

  if tg_op = 'INSERT' then
    status_ar := 'تم استلام الطلب';
    title_ar := 'تم إنشاء طلبك';
  else
    status_ar := case new.status::text
      when 'accepted' then 'تم تأكيد الطلب'
      when 'preparing' then 'طلبك قيد التجهيز'
      when 'ready' then 'طلبك جاهز'
      when 'out_for_delivery' then 'خرج طلبك للتوصيل'
      when 'delivered' then 'تم تسليم طلبك'
      when 'cancelled' then 'تم إلغاء الطلب'
      when 'refunded' then 'تم استرداد الطلب'
      else 'تم تحديث حالة الطلب'
    end;
    title_ar := 'تحديث الطلب';
  end if;

  insert into public.notifications (user_id, title, body, data)
  values (new.customer_id,
    jsonb_build_object('ar', title_ar, 'en', 'Order update'),
    jsonb_build_object('ar', status_ar || ' رقم ' || new.order_number, 'en', 'Order ' || new.order_number || ' status updated'),
    jsonb_build_object('order_id', new.id, 'href', '/account/orders'));

  if owner_id is not null then
    insert into public.notifications (user_id, title, body, data)
    values (owner_id,
      jsonb_build_object('ar', case when tg_op = 'INSERT' then 'طلب جديد' else 'تحديث الطلب' end, 'en', 'Order update'),
      jsonb_build_object('ar', status_ar || ' رقم ' || new.order_number, 'en', 'Order ' || new.order_number || ' status updated'),
      jsonb_build_object('order_id', new.id, 'href', '/merchant/orders'));
  end if;

  if new.driver_id is not null and new.driver_id is distinct from new.customer_id then
    insert into public.notifications (user_id, title, body, data)
    values (new.driver_id,
      jsonb_build_object('ar', 'تحديث التوصيل', 'en', 'Delivery update'),
      jsonb_build_object('ar', 'طلب ' || new.order_number || ': ' || status_ar, 'en', 'Order ' || new.order_number || ': ' || status_ar),
      jsonb_build_object('order_id', new.id, 'href', '/account/orders'));
  end if;
  return new;
end;
$$;
