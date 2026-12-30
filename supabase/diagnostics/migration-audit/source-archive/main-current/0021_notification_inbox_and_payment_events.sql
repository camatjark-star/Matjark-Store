alter table public.notifications
  add column if not exists is_archived boolean not null default false;

create index if not exists idx_notifications_inbox
  on public.notifications (user_id, is_archived, created_at desc);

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

create or replace function public.notify_payment_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_row record;
  payment_title text;
  payment_body text;
begin
  if tg_op <> 'UPDATE' or old.status is not distinct from new.status then
    return new;
  end if;

  select o.id, o.customer_id, o.order_number
    into order_row from public.orders o where o.id = new.order_id;
  if order_row.customer_id is null then return new; end if;

  if new.status::text = 'paid' then
    payment_title := 'تم تأكيد الدفع'; payment_body := 'تم تأكيد الدفع للطلب رقم ' || order_row.order_number;
  elsif new.status::text = 'failed' then
    payment_title := 'تعذر تأكيد الدفع'; payment_body := 'لم يتم اعتماد الدفع للطلب رقم ' || order_row.order_number;
  elsif new.status::text = 'refunded' then
    payment_title := 'تم استرداد المبلغ'; payment_body := 'تم تسجيل استرداد للطلب رقم ' || order_row.order_number;
  else
    return new;
  end if;

  insert into public.notifications (user_id, title, body, data)
  values (order_row.customer_id,
    jsonb_build_object('ar', payment_title, 'en', 'Payment update'),
    jsonb_build_object('ar', payment_body, 'en', 'Payment status changed for order ' || order_row.order_number),
    jsonb_build_object('order_id', order_row.id, 'payment_id', new.id, 'href', '/account/orders'));
  return new;
end;
$$;

drop trigger if exists trg_payment_status_notify on public.payments;
create trigger trg_payment_status_notify
after update of status on public.payments
for each row execute function public.notify_payment_change();

create or replace function public.send_admin_notification(p_audience text,p_user_id uuid,p_title text,p_body text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
  recipient_role public.user_role;
  safe_title text := left(btrim(coalesce(p_title,'')),120);
  safe_body text := left(btrim(coalesce(p_body,'')),1000);
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if safe_title='' or safe_body='' then raise exception 'Title and message are required'; end if;
  if p_audience not in ('user','customers','merchants','staff') then raise exception 'Invalid audience'; end if;
  if p_audience='user' and p_user_id is null then raise exception 'A user is required'; end if;
  if p_audience='user' and not exists (select 1 from public.profiles p where p.id=p_user_id and p.is_active) then raise exception 'Active recipient not found'; end if;
  recipient_role := case when p_audience='customers' then 'customer'::public.user_role when p_audience='merchants' then 'vendor'::public.user_role else null end;

  insert into public.notifications(user_id,title,body,data)
  select p.id,jsonb_build_object('ar',safe_title,'en',safe_title),jsonb_build_object('ar',safe_body,'en',safe_body),
    jsonb_build_object('source','admin_broadcast','created_by',auth.uid(),'audience',p_audience)
  from public.profiles p
  where p.is_active and (
    (p_audience='user' and p.id=p_user_id)
    or (recipient_role is not null and p.role=recipient_role)
    or (p_audience='staff' and p.role in ('admin'::public.user_role,'super_admin'::public.user_role,'driver'::public.user_role))
  );
  get diagnostics inserted_count = row_count;
  if inserted_count=0 then raise exception 'No active recipients found'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'notifications_sent','notification',jsonb_build_object('audience',p_audience,'recipient_count',inserted_count));
  return inserted_count;
end;
$$;

revoke all on function public.send_admin_notification(text,uuid,text,text) from public,anon;
grant execute on function public.send_admin_notification(text,uuid,text,text) to authenticated;

do $$
begin
  if exists (select 1 from pg_publication where pubname='supabase_realtime')
    and not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='notifications') then
    alter publication supabase_realtime add table public.notifications;
  end if;
exception when insufficient_privilege then
  null;
end;
$$;
