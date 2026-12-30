begin;

create or replace function public.notify_order_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parent_scope text;
  v_event_key text;
  v_vendor_owner uuid;
  v_status_ar text;
  v_title_ar text;
begin
  v_parent_scope := coalesce(new.parent_order_id, new.id)::text;
  if tg_op = 'INSERT' then
    v_event_key := 'created';
    v_status_ar := 'تم استلام الطلب';
    v_title_ar := 'تم إنشاء طلبك';
  else
    if new.status is not distinct from old.status then
      return new;
    end if;
    v_event_key := 'status:' || new.status::text;
    v_status_ar := case new.status::text
      when 'accepted' then 'تم تأكيد الطلب'
      when 'preparing' then 'طلبك قيد التجهيز'
      when 'ready' then 'طلبك جاهز'
      when 'out_for_delivery' then 'خرج طلبك للتوصيل'
      when 'delivered' then 'تم تسليم طلبك'
      when 'cancelled' then 'تم إلغاء الطلب'
      when 'refunded' then 'تم استرداد الطلب'
      else 'تم تحديث حالة الطلب'
    end;
    v_title_ar := 'تحديث الطلب';
  end if;

  if tg_op = 'INSERT' then
    insert into public.notifications(
      user_id, vendor_id, order_id, title, body, category, recipient_role, dedupe_key, data
    ) values (
      new.customer_id,
      new.vendor_id,
      new.id,
      jsonb_build_object('en', 'Order update', 'ar', v_title_ar),
      jsonb_build_object('en', 'Order ' || new.order_number || ' status updated', 'ar', v_status_ar || ' رقم ' || new.order_number),
      'order_updates',
      'customer'::public.user_role,
      'checkout-customer-created:' || v_parent_scope,
      jsonb_build_object(
        'order_id', new.id,
        'parent_order_id', new.parent_order_id,
        'href', '/account/orders/' || new.id::text
      )
    ) on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  else
    -- Status updates stay scoped to the child order: different stores can
    -- progress independently under one parent checkout.
    insert into public.notifications(
      user_id, vendor_id, order_id, title, body, category, recipient_role, dedupe_key, data
    ) values (
      new.customer_id,
      new.vendor_id,
      new.id,
      jsonb_build_object('en', 'Order update', 'ar', v_title_ar),
      jsonb_build_object('en', 'Order ' || new.order_number || ' status updated', 'ar', v_status_ar || ' رقم ' || new.order_number),
      'order_updates',
      'customer'::public.user_role,
      'checkout-customer-' || v_event_key || ':' || new.id::text,
      jsonb_build_object(
        'order_id', new.id,
        'parent_order_id', new.parent_order_id,
        'href', '/account/orders/' || new.id::text
      )
    ) on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  end if;

  select v.owner_id into v_vendor_owner
  from public.vendors v
  where v.id = new.vendor_id;

  if v_vendor_owner is not null then
    insert into public.notifications(
      user_id, vendor_id, order_id, title, body, category, recipient_role, dedupe_key, data
    ) values (
      v_vendor_owner,
      new.vendor_id,
      new.id,
      case when tg_op = 'INSERT'
        then jsonb_build_object('en', 'Order update', 'ar', 'طلب جديد')
        else jsonb_build_object('en', 'Order update', 'ar', v_title_ar)
      end,
      jsonb_build_object('en', 'Order ' || new.order_number || ' status updated', 'ar', v_status_ar || ' رقم ' || new.order_number),
      'order_updates',
      'vendor'::public.user_role,
      'checkout-vendor-' || v_event_key || ':' || new.id::text,
      jsonb_build_object(
        'order_id', new.id,
        'parent_order_id', new.parent_order_id,
        'href', '/merchant/orders/' || new.id::text
      )
    ) on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  end if;

  if new.driver_id is not null then
    insert into public.notifications(
      user_id, vendor_id, order_id, title, body, category, recipient_role, dedupe_key, data
    ) values (
      new.driver_id,
      new.vendor_id,
      new.id,
      jsonb_build_object('en', 'Delivery updated', 'ar', 'تم تحديث التوصيل'),
      jsonb_build_object('en', 'Order ' || new.status::text, 'ar', 'الطلب ' || v_status_ar),
      'order_updates',
      'driver'::public.user_role,
      'checkout-driver-' || v_event_key || ':' || new.id::text,
      jsonb_build_object('order_id', new.id, 'href', '/driver/orders/' || new.id::text)
    ) on conflict (user_id, dedupe_key) where dedupe_key is not null do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.notify_order_change() from public, anon;
grant execute on function public.notify_order_change() to authenticated, service_role;

commit;
