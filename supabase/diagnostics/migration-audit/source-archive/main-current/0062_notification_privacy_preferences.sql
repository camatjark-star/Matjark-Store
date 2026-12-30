-- Additive notification privacy, preference, and delivery protections.
-- Existing inbox rows are retained and classified as general notifications.
alter table public.notifications
  add column if not exists category text not null default 'general',
  add column if not exists recipient_role public.user_role,
  add column if not exists vendor_id uuid references public.vendors(id) on delete set null,
  add column if not exists order_id uuid references public.orders(id) on delete set null,
  add column if not exists ticket_id uuid references public.support_tickets(id) on delete set null,
  add column if not exists required_permission text,
  add column if not exists dedupe_key text;

update public.notifications n
set order_id = nullif(n.data->>'order_id','')::uuid
where n.order_id is null and n.data ? 'order_id'
  and n.data->>'order_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
update public.notifications n
set ticket_id = nullif(n.data->>'ticket_id','')::uuid
where n.ticket_id is null and n.data ? 'ticket_id'
  and n.data->>'ticket_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
create unique index if not exists notifications_user_dedupe_key
  on public.notifications(user_id,dedupe_key) where dedupe_key is not null;
create index if not exists notifications_admin_permission_idx
  on public.notifications(required_permission,created_at desc) where required_permission is not null;

create table if not exists public.notification_preferences (
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null check (category in (
    'marketing_offers','order_updates','payment_updates','support_updates','important',
    'merchant_orders','inventory','sales','finance','admin_orders','admin_merchants',
    'admin_payments','admin_settlements','admin_support','admin_inventory','admin_system'
  )),
  push_enabled boolean not null default true,
  email_enabled boolean not null default false,
  marketing_consent boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key(user_id,category),
  check (category = 'marketing_offers' or not marketing_consent),
  check (not email_enabled)
);
alter table public.notification_preferences enable row level security;
revoke all on public.notification_preferences from public,anon,authenticated;
grant select,insert,update,delete on public.notification_preferences to authenticated;
drop policy if exists notification_preferences_owner on public.notification_preferences;
create policy notification_preferences_owner on public.notification_preferences for all to authenticated
  using (user_id=auth.uid() and public.is_active_account())
  with check (user_id=auth.uid() and public.is_active_account());

create or replace function public.guard_notification_preference()
returns trigger language plpgsql security definer set search_path='' as $$
declare app_role public.user_role;
begin
  select p.role into app_role from public.profiles p where p.id=new.user_id and p.is_active;
  if not found then raise exception 'Active account required' using errcode='42501'; end if;
  if new.category='marketing_offers' and app_role<>'customer'::public.user_role then
    raise exception 'Marketing preferences are customer-only' using errcode='42501';
  end if;
  if app_role='customer'::public.user_role then
    if new.category not in ('marketing_offers','order_updates','payment_updates','support_updates','important') then
      raise exception 'Preference category is not available to customers' using errcode='42501';
    end if;
  elsif app_role='vendor'::public.user_role then
    if new.category not in ('merchant_orders','inventory','sales','finance','support_updates','important') then
      raise exception 'Preference category is not available to merchants' using errcode='42501';
    end if;
  elsif app_role in ('admin'::public.user_role,'super_admin'::public.user_role) then
    if new.category='admin_orders' and not public.has_staff_permission('orders.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_merchants' and not public.has_staff_permission('stores.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_payments' and not public.has_staff_permission('payments.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_settlements' and not public.has_staff_permission('settlements.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_support' and not public.has_staff_permission('support.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_inventory' and not public.has_staff_permission('inventory.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_system' and not public.has_staff_permission('system.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category not in ('admin_orders','admin_merchants','admin_payments','admin_settlements','admin_support','admin_inventory','admin_system','important') then
      raise exception 'Preference category is not available to staff' using errcode='42501';
    end if;
  else
    raise exception 'Unsupported account role' using errcode='42501';
  end if;
  new.email_enabled:=false;
  new.updated_at:=now();
  return new;
end;
$$;
revoke all on function public.guard_notification_preference() from public,anon,authenticated;
drop trigger if exists guard_notification_preference on public.notification_preferences;
create trigger guard_notification_preference before insert or update on public.notification_preferences
for each row execute function public.guard_notification_preference();

-- Inbox data is private to its recipient, including for staff and administrators.
drop policy if exists notifications_owner on public.notifications;
drop policy if exists notifications_owner_read on public.notifications;
drop policy if exists notifications_owner_update on public.notifications;
drop policy if exists notifications_staff_scope_read on public.notifications;
create policy notifications_owner on public.notifications for all to authenticated
  using (user_id=auth.uid() and public.is_active_account()
    and not coalesce(data->>'source'='admin_broadcast' and data->>'audience' in ('all','staff'),false))
  with check (user_id=auth.uid() and public.is_active_account()
    and not coalesce(data->>'source'='admin_broadcast' and data->>'audience' in ('all','staff'),false));
create policy notifications_staff_scope_read on public.notifications for select to authenticated
  using (required_permission is not null and public.has_staff_permission(required_permission));
revoke all on public.notifications from anon,authenticated;
grant select on public.notifications to authenticated;
grant update(is_read,is_archived) on public.notifications to authenticated;
grant all on public.notifications to service_role;

alter table public.staff_permission_grants drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants add constraint staff_permission_grants_permission_key_check
  check(permission_key in ('catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage',
    'shipping.manage','reports.view','payments.manage','stores.manage','support.manage','commissions.manage',
    'settlements.manage','system.manage','notifications.manage'));

-- The only client-callable broadcast is a consent-respecting customer offer.
create or replace function public.send_admin_notification(
  p_audience text,p_user_id uuid,p_title text,p_body text
) returns integer
language plpgsql security definer set search_path=''
as $$
declare
  inserted_count integer;
  safe_title text := left(btrim(coalesce(p_title,'')),120);
  safe_body text := left(btrim(coalesce(p_body,'')),1000);
begin
  if not public.has_staff_permission('notifications.manage') then
    raise exception 'Notification management permission required' using errcode='42501';
  end if;
  if safe_title='' or safe_body='' then raise exception 'Title and message are required' using errcode='22023'; end if;
  if p_audience not in ('user','customers') then raise exception 'Unsupported notification audience' using errcode='22023'; end if;
  if p_audience='user' then
    if p_user_id is null or not exists(select 1 from public.profiles p where p.id=p_user_id and p.is_active) then
      raise exception 'Active recipient not found' using errcode='P0002';
    end if;
    insert into public.notifications(user_id,title,body,category,recipient_role,data)
    select p.id,jsonb_build_object('ar',safe_title,'en',safe_title),jsonb_build_object('ar',safe_body,'en',safe_body),
      'important',p.role,jsonb_build_object('source','admin_direct','created_by',auth.uid())
    from public.profiles p where p.id=p_user_id and p.is_active;
  else
    insert into public.notifications(user_id,title,body,category,recipient_role,data)
    select p.id,jsonb_build_object('ar',safe_title,'en',safe_title),jsonb_build_object('ar',safe_body,'en',safe_body),
      'marketing_offers',p.role,jsonb_build_object('source','admin_campaign','created_by',auth.uid())
    from public.profiles p
    join public.notification_preferences pref on pref.user_id=p.id and pref.category='marketing_offers'
    where p.is_active and p.role='customer'::public.user_role and pref.marketing_consent;
  end if;
  get diagnostics inserted_count=row_count;
  if inserted_count=0 then raise exception 'No eligible recipients found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(auth.uid(),'notifications_sent','notification',jsonb_build_object('audience',p_audience,'recipient_count',inserted_count));
  return inserted_count;
end;
$$;
revoke all on function public.send_admin_notification(text,uuid,text,text) from public,anon;
grant execute on function public.send_admin_notification(text,uuid,text,text) to authenticated;

-- Support messages notify staff only when authored by the requester; staff replies
-- notify only that ticket's requester. Internal notes never enter an inbox.
create or replace function public.notify_support_activity()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  t public.support_tickets%rowtype;
  sender_role public.user_role;
  staff_user record;
  target_href text;
begin
  if new.is_internal then return new; end if;
  select * into t from public.support_tickets where id=new.ticket_id;
  if not found then return new; end if;
  select p.role into sender_role from public.profiles p where p.id=new.author_id and p.is_active;
  if new.author_id=t.requester_id then
    for staff_user in
      select p.id from public.profiles p
      where p.is_active and p.role in ('admin'::public.user_role,'super_admin'::public.user_role)
        and (p.role='super_admin'::public.user_role or not coalesce(p.staff_permissions_enforced,false)
          or exists(select 1 from public.staff_permission_grants g where g.profile_id=p.id and g.permission_key='support.manage'))
    loop
      insert into public.notifications(user_id,title,body,category,recipient_role,required_permission,ticket_id,dedupe_key,data)
      values(staff_user.id,jsonb_build_object('ar','تذكرة دعم جديدة','en','New support ticket'),
        jsonb_build_object('ar',t.ticket_number||' · '||t.subject,'en',t.ticket_number||' · '||t.subject),
        'admin_support',(select role from public.profiles where id=staff_user.id),'support.manage',t.id,
        'support-request:'||new.id,jsonb_build_object('href','/admin/support','ticket_id',t.id));
    end loop;
  elsif sender_role in ('admin'::public.user_role,'super_admin'::public.user_role) then
    target_href:='/account/support';
    insert into public.notifications(user_id,title,body,category,recipient_role,ticket_id,dedupe_key,data)
    select t.requester_id,jsonb_build_object('ar','رد جديد من الدعم','en','New support reply'),
      jsonb_build_object('ar','تم الرد على التذكرة '||t.ticket_number,'en','Support replied to '||t.ticket_number),
      'support_updates',p.role,t.id,'support-reply:'||new.id,
      jsonb_build_object('href',target_href,'ticket_id',t.id)
    from public.profiles p where p.id=t.requester_id and p.is_active;
  end if;
  return new;
end;
$$;
revoke all on function public.notify_support_activity() from public,anon,authenticated;

create or replace function public.notify_order_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  status_ar text;
  owner_id uuid;
  title_ar text;
begin
  if tg_op='UPDATE' and new.status is not distinct from old.status then return new; end if;
  select v.owner_id into owner_id from public.vendors v where v.id=new.vendor_id;
  if tg_op='INSERT' then
    status_ar:='تم استلام الطلب';
    title_ar:='تم إنشاء طلبك';
  else
    status_ar:=case new.status::text
      when 'accepted' then 'تم تأكيد الطلب'
      when 'preparing' then 'طلبك قيد التجهيز'
      when 'ready' then 'طلبك جاهز'
      when 'out_for_delivery' then 'خرج طلبك للتوصيل'
      when 'delivered' then 'تم تسليم طلبك'
      when 'cancelled' then 'تم إلغاء الطلب'
      when 'refunded' then 'تم استرداد الطلب'
      else 'تم تحديث حالة الطلب' end;
    title_ar:='تحديث الطلب';
  end if;
  insert into public.notifications(user_id,title,body,category,recipient_role,vendor_id,order_id,data)
  values(new.customer_id,jsonb_build_object('ar',title_ar,'en','Order update'),
    jsonb_build_object('ar',status_ar||' رقم '||new.order_number,'en','Order '||new.order_number||' status updated'),
    'order_updates','customer'::public.user_role,new.vendor_id,new.id,
    jsonb_build_object('order_id',new.id,'vendor_id',new.vendor_id,'href','/account/orders/'||new.id))
  on conflict do nothing;
  if owner_id is not null then
    insert into public.notifications(user_id,title,body,category,recipient_role,vendor_id,order_id,data)
    values(owner_id,jsonb_build_object('ar',case when tg_op='INSERT' then 'طلب جديد' else 'تحديث الطلب' end,'en','Order update'),
      jsonb_build_object('ar',status_ar||' رقم '||new.order_number,'en','Order '||new.order_number||' status updated'),
      'merchant_orders','vendor'::public.user_role,new.vendor_id,new.id,
      jsonb_build_object('order_id',new.id,'vendor_id',new.vendor_id,'href','/merchant/orders/'||new.id))
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create or replace function public.notify_payment_change()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  order_row record;
  payment_title text;
  payment_body text;
begin
  if tg_op<>'UPDATE' or old.status is not distinct from new.status then return new; end if;
  select o.id,o.customer_id,o.order_number,o.vendor_id into order_row from public.orders o where o.id=new.order_id;
  if order_row.customer_id is null then return new; end if;
  if new.status::text='paid' then payment_title:='تم تأكيد الدفع';payment_body:='تم تأكيد الدفع للطلب رقم '||order_row.order_number;
  elsif new.status::text='failed' then payment_title:='تعذر تأكيد الدفع';payment_body:='لم يتم اعتماد الدفع للطلب رقم '||order_row.order_number;
  elsif new.status::text='refunded' then payment_title:='تم استرداد المبلغ';payment_body:='تم تسجيل استرداد للطلب رقم '||order_row.order_number;
  else return new; end if;
  insert into public.notifications(user_id,title,body,category,recipient_role,vendor_id,order_id,data)
  values(order_row.customer_id,jsonb_build_object('ar',payment_title,'en','Payment update'),
    jsonb_build_object('ar',payment_body,'en','Payment status changed for order '||order_row.order_number),
    'payment_updates','customer'::public.user_role,order_row.vendor_id,order_row.id,
    jsonb_build_object('order_id',order_row.id,'payment_id',new.id,'vendor_id',order_row.vendor_id,'href','/account/orders/'||order_row.id))
  on conflict do nothing;
  return new;
end;
$$;

-- Persist per-device delivery state so a retry never resends to devices that succeeded.
alter table public.push_delivery_outbox drop constraint if exists push_delivery_outbox_status_check;
alter table public.push_delivery_outbox add constraint push_delivery_outbox_status_check
  check(status in ('pending','processing','delivered','skipped','dead'));
create table if not exists public.push_delivery_attempts (
  id bigint generated always as identity primary key,
  notification_id uuid not null references public.notifications(id) on delete cascade,
  subscription_id uuid not null,
  status text not null check(status in ('pending','delivered','expired','failed')),
  attempts integer not null default 0 check(attempts>=0),
  delivered_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now(),
  unique(notification_id,subscription_id)
);
alter table public.push_delivery_attempts enable row level security;
revoke all on public.push_delivery_attempts from public,anon,authenticated;
grant select,insert,update,delete on public.push_delivery_attempts to service_role;

create table if not exists public.notification_campaigns (
  id uuid primary key default gen_random_uuid(),
  created_by uuid not null references public.profiles(id) on delete restrict,
  title text not null check(length(btrim(title)) between 1 and 120),
  body text not null check(length(btrim(body)) between 1 and 1000),
  image_url text,
  href text not null default '/store',
  audience text not null default 'customers_opted_in' check(audience='customers_opted_in'),
  starts_at timestamptz not null default now(),
  ends_at timestamptz not null default (now()+interval '30 days'),
  status text not null default 'scheduled' check(status in ('scheduled','sent','expired')),
  recipient_count integer not null default 0 check(recipient_count>=0),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  check(ends_at>starts_at),
  check(image_url is null or image_url like '/%' or image_url ~* '^https://[^/@]+')
);
create index if not exists notification_campaigns_due_idx on public.notification_campaigns(starts_at,id) where status='scheduled';
alter table public.notification_campaigns enable row level security;
revoke all on public.notification_campaigns from public,anon,authenticated;
grant select on public.notification_campaigns to authenticated;
grant select,insert,update,delete on public.notification_campaigns to service_role;
drop policy if exists notification_campaigns_staff_read on public.notification_campaigns;
create policy notification_campaigns_staff_read on public.notification_campaigns for select to authenticated
  using(public.has_staff_permission('notifications.manage'));

create or replace function public.materialize_notification_campaign(p_campaign_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare c public.notification_campaigns%rowtype; inserted_count integer;
begin
  select * into c from public.notification_campaigns where id=p_campaign_id and status='scheduled' for update;
  if not found then return 0; end if;
  if c.starts_at>now() then return 0; end if;
  if c.ends_at<=now() then update public.notification_campaigns set status='expired' where id=c.id;return 0;end if;
  insert into public.notifications(user_id,title,body,category,recipient_role,data,dedupe_key)
  select p.id,jsonb_build_object('ar',c.title,'en',c.title),jsonb_build_object('ar',c.body,'en',c.body),
    'marketing_offers','customer'::public.user_role,
    jsonb_strip_nulls(jsonb_build_object('source','admin_campaign','campaign_id',c.id,'href',c.href,'image_url',c.image_url)),
    'campaign:'||c.id::text
  from public.profiles p
  join public.notification_preferences pref on pref.user_id=p.id and pref.category='marketing_offers' and pref.marketing_consent
  where p.is_active and p.role='customer'::public.user_role
  on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  get diagnostics inserted_count=row_count;
  update public.notification_campaigns set status='sent',recipient_count=inserted_count,sent_at=now() where id=c.id;
  return inserted_count;
end;
$$;
revoke all on function public.materialize_notification_campaign(uuid) from public,anon,authenticated;

create or replace function public.create_notification_campaign(
  p_title text,p_body text,p_image_url text default null,p_href text default '/store',
  p_starts_at timestamptz default null,p_ends_at timestamptz default null
) returns table(campaign_id uuid,status text,recipient_count integer)
language plpgsql security definer set search_path='' as $$
declare
  c public.notification_campaigns%rowtype;
  starts_at_value timestamptz:=coalesce(p_starts_at,now());
  ends_at_value timestamptz:=coalesce(p_ends_at,coalesce(p_starts_at,now())+interval '30 days');
begin
  if not public.has_staff_permission('notifications.manage') then raise exception 'Notification management permission required' using errcode='42501'; end if;
  if length(btrim(coalesce(p_title,''))) not between 1 and 120 or length(btrim(coalesce(p_body,''))) not between 1 and 1000 then
    raise exception 'Campaign title and body are required' using errcode='22023';
  end if;
  if starts_at_value>=ends_at_value or ends_at_value<=now() then raise exception 'Campaign schedule is invalid or already ended' using errcode='22023'; end if;
  if p_href is null or left(p_href,1)<>'/' or left(p_href,2)='//' or p_href ~ '[[:cntrl:]]' then
    raise exception 'Campaign link must be a safe local path' using errcode='22023';
  end if;
  if p_image_url is not null and ((left(p_image_url,1)='/' and (left(p_image_url,2)='//' or p_image_url ~ '[[:cntrl:]]'))
    or (left(p_image_url,1)<>'/' and p_image_url!~* '^https://[^/@]+')) then
    raise exception 'Campaign image must use a local path or HTTPS URL' using errcode='22023';
  end if;
  insert into public.notification_campaigns(created_by,title,body,image_url,href,starts_at,ends_at)
  values(auth.uid(),btrim(p_title),btrim(p_body),nullif(btrim(p_image_url),''),p_href,starts_at_value,ends_at_value) returning * into c;
  if c.starts_at<=now() then
    perform public.materialize_notification_campaign(c.id);
    select * into c from public.notification_campaigns where id=c.id;
  end if;
  return query select c.id,c.status,c.recipient_count;
end;
$$;
revoke all on function public.create_notification_campaign(text,text,text,text,timestamptz,timestamptz) from public,anon;
grant execute on function public.create_notification_campaign(text,text,text,text,timestamptz,timestamptz) to authenticated;

create or replace function public.dispatch_notification_campaigns(p_limit integer default 50)
returns integer language plpgsql security definer set search_path='' as $$
declare c record; processed integer:=0;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  update public.notification_campaigns set status='expired' where status='scheduled' and ends_at<=now();
  for c in select id from public.notification_campaigns where status='scheduled' and starts_at<=now() and ends_at>now()
    order by starts_at,id for update skip locked limit greatest(1,least(coalesce(p_limit,50),200))
  loop
    perform public.materialize_notification_campaign(c.id);processed:=processed+1;
  end loop;
  return processed;
end;
$$;
revoke all on function public.dispatch_notification_campaigns(integer) from public,anon,authenticated;
grant execute on function public.dispatch_notification_campaigns(integer) to service_role;

create or replace function public.get_notification_campaign_delivery_summary(p_campaign_id uuid)
returns table(recipient_count integer,push_delivered integer,push_pending integer,push_failed integer,push_skipped integer)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('notifications.manage') then raise exception 'Notification management permission required' using errcode='42501'; end if;
  return query select c.recipient_count,
    count(o.id) filter(where o.status='delivered')::int,
    count(o.id) filter(where o.status in ('pending','processing'))::int,
    count(o.id) filter(where o.status='dead')::int,
    count(o.id) filter(where o.status='skipped')::int
  from public.notification_campaigns c
  left join public.notifications n on n.data->>'campaign_id'=c.id::text
  left join public.push_delivery_outbox o on o.notification_id=n.id
  where c.id=p_campaign_id group by c.id,c.recipient_count;
end;
$$;
revoke all on function public.get_notification_campaign_delivery_summary(uuid) from public,anon;
grant execute on function public.get_notification_campaign_delivery_summary(uuid) to authenticated;

create or replace function public.preview_notification_campaign_recipients()
returns integer language plpgsql stable security definer set search_path='' as $$
declare eligible integer;
begin
  if not public.has_staff_permission('notifications.manage') then raise exception 'Notification management permission required' using errcode='42501'; end if;
  select count(*)::int into eligible from public.profiles p
  join public.notification_preferences pref on pref.user_id=p.id and pref.category='marketing_offers' and pref.marketing_consent
  where p.is_active and p.role='customer'::public.user_role;
  return eligible;
end;
$$;
revoke all on function public.preview_notification_campaign_recipients() from public,anon;
grant execute on function public.preview_notification_campaign_recipients() to authenticated;

