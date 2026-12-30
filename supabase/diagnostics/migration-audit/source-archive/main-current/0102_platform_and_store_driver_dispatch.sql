begin;

create extension if not exists pg_cron with schema pg_catalog;

alter table public.vendors add column if not exists delivery_driver_mode text not null default 'platform';
alter table public.vendors drop constraint if exists vendors_delivery_driver_mode_check;
alter table public.vendors add constraint vendors_delivery_driver_mode_check check (delivery_driver_mode in ('platform','store'));

alter table public.driver_profiles add column if not exists driver_type text not null default 'platform';
alter table public.driver_profiles drop constraint if exists driver_profiles_driver_type_check;
alter table public.driver_profiles add constraint driver_profiles_driver_type_check check (driver_type='platform');

alter table public.orders
  add column if not exists delivery_driver_type text not null default 'platform',
  add column if not exists store_driver_id uuid,
  add column if not exists driver_dispatch_version integer not null default 0;

create table if not exists public.store_drivers (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete cascade,
  driver_type text not null default 'store' check (driver_type='store'),
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  phone text not null check (char_length(btrim(phone)) between 7 and 30),
  vehicle_type text not null check (vehicle_type in ('motorcycle','car','van','bicycle','other')),
  vehicle_model text not null check (char_length(btrim(vehicle_model)) between 1 and 100),
  plate_number text not null check (char_length(btrim(plate_number)) between 2 and 40),
  is_active boolean not null default true,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(vendor_id,id)
);
create index if not exists store_drivers_vendor_active_idx on public.store_drivers(vendor_id,is_active,created_at desc);

do $$ begin
  if not exists(select 1 from pg_constraint where conrelid='public.orders'::regclass and conname='orders_store_driver_id_fkey') then
    alter table public.orders add constraint orders_store_driver_id_fkey foreign key(store_driver_id) references public.store_drivers(id) on delete restrict;
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.orders'::regclass and conname='orders_delivery_driver_type_check') then
    alter table public.orders add constraint orders_delivery_driver_type_check check (delivery_driver_type in ('platform','store'));
  end if;
  if not exists(select 1 from pg_constraint where conrelid='public.orders'::regclass and conname='orders_single_driver_type_check') then
    alter table public.orders add constraint orders_single_driver_type_check check (
      (driver_id is null or (delivery_driver_type='platform' and store_driver_id is null)) and
      (store_driver_id is null or (delivery_driver_type='store' and driver_id is null))
    );
  end if;
end $$;
create index if not exists orders_delivery_driver_type_status_idx on public.orders(delivery_driver_type,status,created_at desc);
create index if not exists orders_store_driver_status_idx on public.orders(store_driver_id,status) where store_driver_id is not null;

create table if not exists public.platform_delivery_dispatches (
  order_id uuid primary key references public.orders(id) on delete cascade,
  status text not null default 'searching' check (status in ('searching','offered','assigned','manual_required','cancelled')),
  current_offer_id uuid,
  attempt_count integer not null default 0 check (attempt_count>=0),
  started_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.driver_delivery_offers (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  driver_id uuid not null references public.profiles(id) on delete restrict,
  offer_number integer not null check (offer_number>0),
  status text not null default 'offered' check (status in ('offered','accepted','declined','expired','cancelled')),
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null,
  responded_at timestamptz,
  response_note text check (response_note is null or char_length(response_note)<=300),
  unique(order_id,driver_id),
  unique(order_id,offer_number),
  check (expires_at>offered_at)
);
create unique index if not exists driver_delivery_offers_one_open_per_order_idx on public.driver_delivery_offers(order_id) where status='offered';
create unique index if not exists driver_delivery_offers_one_open_per_driver_idx on public.driver_delivery_offers(driver_id) where status='offered';
create index if not exists driver_delivery_offers_expiry_idx on public.driver_delivery_offers(expires_at,order_id) where status='offered';

create table if not exists public.delivery_assignment_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  delivery_driver_type text not null check (delivery_driver_type in ('platform','store')),
  event_type text not null check (event_type in ('dispatch_started','driver_offered','driver_declined','driver_offer_expired','driver_accepted','no_driver_available','admin_assigned','store_assigned','store_driver_disabled','dispatch_cancelled')),
  platform_driver_id uuid references public.profiles(id) on delete set null,
  store_driver_id uuid references public.store_drivers(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists delivery_assignment_events_order_idx on public.delivery_assignment_events(order_id,created_at desc);

insert into public.app_settings(key,value) values('delivery.platform_offer_timeout_seconds','45'::jsonb) on conflict(key) do nothing;
update public.app_settings set value='true'::jsonb,updated_at=now()
  where key='delivery.merchant_driver_management_enabled' and value is distinct from 'true'::jsonb;

alter table public.store_drivers enable row level security;
alter table public.platform_delivery_dispatches enable row level security;
alter table public.driver_delivery_offers enable row level security;
alter table public.delivery_assignment_events enable row level security;
drop policy if exists store_drivers_owner_read on public.store_drivers;
create policy store_drivers_owner_read on public.store_drivers for select to authenticated
  using (public.owns_vendor(vendor_id) or public.has_staff_permission('drivers.manage'));
drop policy if exists platform_dispatch_admin_read on public.platform_delivery_dispatches;
create policy platform_dispatch_admin_read on public.platform_delivery_dispatches for select to authenticated
  using (public.has_staff_permission('drivers.manage'));
drop policy if exists driver_delivery_offers_related_read on public.driver_delivery_offers;
create policy driver_delivery_offers_related_read on public.driver_delivery_offers for select to authenticated
  using (driver_id=auth.uid() or public.has_staff_permission('drivers.manage'));
drop policy if exists delivery_assignment_events_related_read on public.delivery_assignment_events;
create policy delivery_assignment_events_related_read on public.delivery_assignment_events for select to authenticated
  using (public.has_staff_permission('drivers.manage') or platform_driver_id=auth.uid() or
    (delivery_driver_type='store' and exists(select 1 from public.orders o where o.id=order_id and public.owns_vendor(o.vendor_id))));
grant select on public.store_drivers,public.platform_delivery_dispatches,public.driver_delivery_offers,public.delivery_assignment_events to authenticated;
revoke insert,update,delete on public.store_drivers,public.platform_delivery_dispatches,public.driver_delivery_offers,public.delivery_assignment_events from authenticated,anon;

create or replace function public.snapshot_vendor_delivery_driver_mode()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  select coalesce(v.delivery_driver_mode,'platform') into new.delivery_driver_type from public.vendors v where v.id=new.vendor_id;
  new.delivery_driver_type:=coalesce(new.delivery_driver_type,'platform');
  return new;
end;
$$;
drop trigger if exists orders_snapshot_delivery_driver_mode on public.orders;
create trigger orders_snapshot_delivery_driver_mode before insert on public.orders
  for each row execute function public.snapshot_vendor_delivery_driver_mode();

create or replace function public.set_vendor_delivery_driver_mode(p_vendor_id uuid,p_mode text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_enabled boolean;
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or not public.owns_vendor(p_vendor_id) then
    raise exception 'Store owner access required' using errcode='42501';
  end if;
  if p_mode not in ('platform','store') then raise exception 'Invalid delivery driver mode' using errcode='22023'; end if;
  if p_mode='store' then
    select coalesce(s.value='true'::jsonb,false) into v_enabled from public.app_settings s where s.key='delivery.merchant_driver_management_enabled';
    if not coalesce(v_enabled,false) then raise exception 'Store drivers are disabled by platform settings' using errcode='42501'; end if;
  end if;
  update public.vendors set delivery_driver_mode=p_mode,updated_at=now() where id=p_vendor_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'store_delivery_driver_mode_updated','vendor',p_vendor_id,jsonb_build_object('mode',p_mode));
  return true;
end;
$$;

create or replace function public.save_vendor_store_driver(
  p_vendor_id uuid,p_full_name text,p_phone text,p_vehicle_type text,p_vehicle_model text,p_plate_number text,p_store_driver_id uuid default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or not public.owns_vendor(p_vendor_id) then
    raise exception 'Store owner access required' using errcode='42501';
  end if;
  if char_length(btrim(p_full_name)) not between 2 and 100
    or char_length(regexp_replace(p_phone,'[^0-9]','','g')) not between 7 and 15
    or p_vehicle_type not in ('motorcycle','car','van','bicycle','other')
    or char_length(btrim(p_vehicle_model)) not between 1 and 100
    or char_length(btrim(p_plate_number)) not between 2 and 40 then
    raise exception 'Invalid store driver fields' using errcode='22023';
  end if;
  if p_store_driver_id is null then
    insert into public.store_drivers(vendor_id,full_name,phone,vehicle_type,vehicle_model,plate_number,created_by)
      values(p_vendor_id,btrim(p_full_name),btrim(p_phone),p_vehicle_type,btrim(p_vehicle_model),btrim(p_plate_number),auth.uid())
      returning id into v_id;
  else
    update public.store_drivers set full_name=btrim(p_full_name),phone=btrim(p_phone),vehicle_type=p_vehicle_type,
      vehicle_model=btrim(p_vehicle_model),plate_number=btrim(p_plate_number),updated_at=now()
      where id=p_store_driver_id and vendor_id=p_vendor_id returning id into v_id;
    if v_id is null then raise exception 'Store driver not found' using errcode='P0002'; end if;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),case when p_store_driver_id is null then 'store_driver_created' else 'store_driver_updated' end,
      'store_driver',v_id,jsonb_build_object('vendor_id',p_vendor_id));
  return v_id;
end;
$$;

create or replace function public.set_vendor_store_driver_active(p_vendor_id uuid,p_store_driver_id uuid,p_is_active boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or not public.owns_vendor(p_vendor_id) then
    raise exception 'Store owner access required' using errcode='42501';
  end if;
  if not p_is_active and exists(select 1 from public.orders o where o.store_driver_id=p_store_driver_id
    and o.vendor_id=p_vendor_id and o.status in ('ready','out_for_delivery')) then
    raise exception 'Store driver has active deliveries' using errcode='23514';
  end if;
  update public.store_drivers set is_active=p_is_active,updated_at=now()
    where id=p_store_driver_id and vendor_id=p_vendor_id;
  if not found then raise exception 'Store driver not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),case when p_is_active then 'store_driver_activated' else 'store_driver_disabled' end,
      'store_driver',p_store_driver_id,jsonb_build_object('vendor_id',p_vendor_id));
  return true;
end;
$$;

create or replace function public.get_vendor_store_drivers(p_vendor_id uuid)
returns table(id uuid,vendor_id uuid,full_name text,phone text,vehicle_type text,vehicle_model text,plate_number text,is_active boolean,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or not public.owns_vendor(p_vendor_id) then
    raise exception 'Store owner access required' using errcode='42501';
  end if;
  return query select d.id,d.vendor_id,d.full_name,d.phone,d.vehicle_type,d.vehicle_model,d.plate_number,d.is_active,d.created_at
    from public.store_drivers d where d.vendor_id=p_vendor_id order by d.is_active desc,d.created_at desc;
end;
$$;

create or replace function public.get_vendor_delivery_activity(p_vendor_id uuid)
returns table(order_id uuid,order_number text,order_status public.order_status,delivery_driver_type text,driver_id uuid,
  driver_name text,vehicle_type text,vehicle_model text,store_driver_id uuid,last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or not public.owns_vendor(p_vendor_id) then
    raise exception 'Store order access required' using errcode='42501';
  end if;
  return query select o.id,o.order_number,o.status,o.delivery_driver_type,o.driver_id,
      case when o.delivery_driver_type='store' then sd.full_name else p.full_name end,
      case when o.delivery_driver_type='store' then sd.vehicle_type else dp.vehicle_type end,
      case when o.delivery_driver_type='store' then sd.vehicle_model else dp.vehicle_model end,
      o.store_driver_id,dp.last_seen_at
    from public.orders o left join public.store_drivers sd on sd.id=o.store_driver_id and sd.vendor_id=o.vendor_id
      left join public.driver_profiles dp on dp.user_id=o.driver_id and dp.driver_type='platform'
      left join public.profiles p on p.id=o.driver_id
    where o.vendor_id=p_vendor_id and o.status in ('pending','accepted','preparing','ready','out_for_delivery','delivered')
    order by o.created_at desc limit 100;
end;
$$;

create or replace function public.get_order_store_driver_public_details(p_order_id uuid)
returns table(store_driver_id uuid,driver_name text,vehicle_type text,vehicle_model text,phone text)
language plpgsql stable security definer set search_path='' as $$
declare v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  select * into v_order from public.orders o where o.id=p_order_id and o.delivery_driver_type='store'
    and o.store_driver_id is not null and o.status='out_for_delivery'
    and (o.customer_id=auth.uid() or public.owns_vendor(o.vendor_id) or public.has_staff_permission('drivers.manage'));
  if not found then return; end if;
  return query select d.id,d.full_name,d.vehicle_type,d.vehicle_model,d.phone from public.store_drivers d
    where d.id=v_order.store_driver_id and d.vendor_id=v_order.vendor_id and d.is_active;
end;
$$;

create or replace function public.assign_store_driver_to_order(p_order_id uuid,p_store_driver_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_order public.orders%rowtype; v_driver public.store_drivers%rowtype; v_version integer;
begin
  if auth.uid() is null or not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role then
    raise exception 'Store owner access required' using errcode='42501';
  end if;
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or not public.owns_vendor(v_order.vendor_id) or v_order.delivery_driver_type<>'store'
     or v_order.status<>'ready' or v_order.admin_deleted_at is not null then
    raise exception 'Order is not eligible for a store driver' using errcode='42501';
  end if;
  select * into v_driver from public.store_drivers where id=p_store_driver_id and vendor_id=v_order.vendor_id and is_active for update;
  if not found then raise exception 'Store driver is not active for this store' using errcode='42501'; end if;
  if exists(select 1 from public.orders o where o.store_driver_id=p_store_driver_id and o.id<>p_order_id and o.status in ('ready','out_for_delivery')) then
    raise exception 'Store driver already has an active delivery' using errcode='23505';
  end if;
  if v_order.store_driver_id=p_store_driver_id then return true; end if;
  perform set_config('matjark.driver_assignment_rpc','on',true);
  update public.orders set driver_id=null,store_driver_id=p_store_driver_id,
    driver_assignment_version=driver_assignment_version+1,driver_assigned_at=now(),
    driver_pickup_confirmed_at=null,driver_delivery_completed_at=null
    where id=p_order_id returning driver_assignment_version into v_version;
  insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,store_driver_id,actor_id,metadata)
    values(p_order_id,'store','store_assigned',p_store_driver_id,auth.uid(),jsonb_build_object('assignment_version',v_version));
  insert into public.notifications(user_id,vendor_id,order_id,title,body,category,recipient_role,dedupe_key,data)
    select o.customer_id,o.vendor_id,o.id,jsonb_build_object('ar','تم تعيين سائق المتجر','en','The store assigned a delivery driver'),
      jsonb_build_object('ar','تم تعيين سائق من المتجر لتوصيل طلبك.','en','A driver from this store was assigned to your order.'),
      'order_updates','customer'::public.user_role,'store-driver-assigned:'||o.id::text||':'||v_version::text,
      jsonb_build_object('order_id',o.id,'href','/orders/'||o.id::text) from public.orders o where o.id=p_order_id
    on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'store_driver_assigned_to_order','order',p_order_id,
      jsonb_build_object('store_driver_id',p_store_driver_id,'assignment_version',v_version));
  return true;
end;
$$;

create or replace function public.advance_platform_driver_dispatch(p_order_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
  v_order public.orders%rowtype;
  v_vendor public.vendors%rowtype;
  v_driver public.driver_profiles%rowtype;
  v_dispatch public.platform_delivery_dispatches%rowtype;
  v_offer_id uuid;
  v_timeout integer;
  v_was_manual boolean;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.delivery_driver_type<>'platform' or v_order.status in ('cancelled','delivered','refunded') then return 'cancelled'; end if;
  if v_order.driver_id is not null then return 'assigned'; end if;
  insert into public.platform_delivery_dispatches(order_id,status) values(p_order_id,'searching') on conflict(order_id) do nothing;
  select * into v_dispatch from public.platform_delivery_dispatches where order_id=p_order_id for update;
  if v_dispatch.status in ('offered','assigned','cancelled') then return v_dispatch.status; end if;
  select * into v_vendor from public.vendors where id=v_order.vendor_id;
  v_timeout:=coalesce((select nullif(value#>>'{}','')::integer from public.app_settings
    where key='delivery.platform_offer_timeout_seconds'),45);
  v_timeout:=greatest(15,least(180,v_timeout));

  select d.* into v_driver from public.driver_profiles d join public.profiles p on p.id=d.user_id
    where d.driver_type='platform' and d.availability_status='available' and d.last_seen_at>now()-interval '2 minutes'
      and p.role='driver'::public.user_role and p.is_active
      and exists(select 1 from unnest(d.work_areas) a where lower(btrim(a)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region))))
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
$$;

create or replace function public.dispatch_platform_order_after_insert()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.delivery_driver_type='platform' then perform public.advance_platform_driver_dispatch(new.id); end if;
  return new;
end;
$$;
drop trigger if exists orders_start_platform_driver_dispatch on public.orders;
create trigger orders_start_platform_driver_dispatch after insert on public.orders
  for each row execute function public.dispatch_platform_order_after_insert();

create or replace function public.get_my_platform_driver_offers()
returns table(offer_id uuid,order_id uuid,order_number text,store_name text,pickup_city text,pickup_region text,delivery_city text,expires_at timestamptz,offered_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or public.current_app_role()<>'driver'::public.user_role
    or not exists(select 1 from public.driver_profiles d where d.user_id=auth.uid() and d.driver_type='platform') then
    raise exception 'Platform driver account required' using errcode='42501';
  end if;
  return query select offer.id,o.id,o.order_number,v.business_name,v.city,v.region,a.city,offer.expires_at,offer.offered_at
    from public.driver_delivery_offers offer join public.orders o on o.id=offer.order_id
      join public.vendors v on v.id=o.vendor_id left join public.addresses a on a.id=o.address_id
    where offer.driver_id=auth.uid() and offer.status='offered' and offer.expires_at>now()
      and o.delivery_driver_type='platform' and o.driver_id is null and o.status not in ('cancelled','delivered','refunded')
    order by offer.expires_at asc;
end;
$$;

create or replace function public.respond_to_platform_driver_offer(p_offer_id uuid,p_decision text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_order_id uuid;
  v_order public.orders%rowtype;
  v_offer public.driver_delivery_offers%rowtype;
  v_driver public.driver_profiles%rowtype;
  v_vendor public.vendors%rowtype;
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
  if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region))))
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
$$;


create or replace function public.process_expired_platform_driver_offers(p_limit integer default 100)
returns integer language plpgsql security definer set search_path='' as $$
declare v_order public.orders%rowtype; v_offer public.driver_delivery_offers%rowtype; v_count integer:=0;
begin
  for v_order in
    select o.* from public.orders o join public.platform_delivery_dispatches d on d.order_id=o.id
      join public.driver_delivery_offers offer on offer.id=d.current_offer_id
    where d.status='offered' and offer.status='offered' and offer.expires_at<=now()
    order by offer.expires_at,o.id limit greatest(1,least(coalesce(p_limit,100),500))
    for update of o skip locked
  loop
    select * into v_offer from public.driver_delivery_offers offer where offer.order_id=v_order.id
      and offer.status='offered' and offer.expires_at<=now() order by offer.expires_at limit 1 for update;
    if not found then continue; end if;
    update public.driver_delivery_offers set status='expired',responded_at=now(),response_note='timeout' where id=v_offer.id;
    update public.platform_delivery_dispatches set status='searching',current_offer_id=null,updated_at=now()
      where order_id=v_order.id and current_offer_id=v_offer.id;
    insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,metadata)
      values(v_order.id,'platform','driver_offer_expired',v_offer.driver_id,jsonb_build_object('offer_id',v_offer.id));
    v_count:=v_count+1;
    perform public.advance_platform_driver_dispatch(v_order.id);
  end loop;
  return v_count;
end;
$$;

create or replace function public.handle_cancelled_platform_delivery()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status in ('cancelled','delivered','refunded') and old.status is distinct from new.status then
    update public.driver_delivery_offers set status='cancelled',responded_at=now(),response_note='order_terminal'
      where order_id=new.id and status='offered';
    update public.platform_delivery_dispatches set status='cancelled',current_offer_id=null,updated_at=now()
      where order_id=new.id and status in ('offered','searching','manual_required');
    if new.status='cancelled' then
      insert into public.delivery_assignment_events(order_id,delivery_driver_type,event_type,platform_driver_id,store_driver_id,actor_id)
        values(new.id,new.delivery_driver_type,'dispatch_cancelled',new.driver_id,new.store_driver_id,auth.uid());
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists orders_cancel_driver_dispatch on public.orders;
create trigger orders_cancel_driver_dispatch after update of status on public.orders
  for each row execute function public.handle_cancelled_platform_delivery();

create or replace function public.assign_order_driver(p_order_id uuid,p_driver_id uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_order public.orders%rowtype; v_vendor public.vendors%rowtype; v_driver public.driver_profiles%rowtype; v_old_driver uuid; v_version integer;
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
    if not exists(select 1 from unnest(v_driver.work_areas) area
      where lower(btrim(area)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region)))) then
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
$$;

create or replace function public.get_platform_driver_manual_queue()
returns table(order_id uuid,order_number text,vendor_id uuid,store_name text,city text,region text,
  created_at timestamptz,driver_id uuid,dispatch_status text,attempt_count integer)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then
    raise exception 'Driver management permission required' using errcode='42501';
  end if;
  return query select o.id,o.order_number,o.vendor_id,v.business_name,v.city,v.region,o.created_at,o.driver_id,
      coalesce(d.status,'manual_required'),coalesce(d.attempt_count,0)
    from public.orders o join public.vendors v on v.id=o.vendor_id
      left join public.platform_delivery_dispatches d on d.order_id=o.id
    where o.delivery_driver_type='platform' and o.status='ready' and o.driver_id is null and o.admin_deleted_at is null
      and (d.order_id is null or d.status='manual_required')
    order by o.created_at asc limit 300;
end;
$$;

create or replace function public.enforce_order_workflow()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor_is_admin boolean:=public.is_admin();
  can_manage_orders boolean:=public.has_staff_permission('orders.manage');
  can_review_payments boolean:=public.has_staff_permission('payments.manage');
  payment_review_rpc boolean:=coalesce(current_setting('matjark.payment_review_rpc',true),'')='on';
  trusted_payment_webhook boolean:=payment_review_rpc and auth.role()='service_role';
  owns_order boolean:=public.owns_vendor(old.vendor_id);
  actor_is_assigned_driver boolean:=old.driver_id=auth.uid() and public.current_app_role()='driver'::public.user_role and public.is_active_account();
begin
  if new.payment_status is distinct from old.payment_status and not actor_is_admin
    and not (can_review_payments and payment_review_rpc) and not trusted_payment_webhook then
    raise exception 'Payment status can only be changed by an authorized payment review' using errcode='42501';
  end if;
  if can_manage_orders and not actor_is_admin
    and (to_jsonb(new)-array['status','accepted_at','delivered_at','updated_at','payment_status']) is distinct from
        (to_jsonb(old)-array['status','accepted_at','delivered_at','updated_at','payment_status']) then
    raise exception 'Scoped order managers may only change order status' using errcode='42501';
  end if;
  if new.driver_id is distinct from old.driver_id and coalesce(current_setting('matjark.driver_assignment_rpc',true),'')<>'on' then
    raise exception 'Driver assignments must use the authorized workflow' using errcode='42501';
  end if;
  if new.status is distinct from old.status then
    if not can_manage_orders and not owns_order and not actor_is_assigned_driver then
      raise exception 'Order management permission required' using errcode='42501';
    end if;
    if actor_is_assigned_driver and not actor_is_admin and not owns_order then
      if not ((old.status='ready' and new.status='out_for_delivery') or (old.status='out_for_delivery' and new.status='delivered')) then
        raise exception 'Driver status transition is not allowed' using errcode='23514';
      end if;
    elsif new.status='refunded' then
      if not actor_is_admin or not (old.status in ('delivered','cancelled') and new.status='refunded')
        or not exists(select 1 from public.payments p where p.order_id=new.id and p.status='refunded'
          and nullif(btrim(p.raw_response->>'refund_reference'),'') is not null) then
        raise exception 'Refunded status requires a recorded payment refund' using errcode='42501';
      end if;
    elsif old.status in ('delivered','cancelled','refunded') then
      raise exception 'Delivered, cancelled, and refunded orders cannot be reopened' using errcode='23514';
    elsif not ((old.status='pending' and new.status in ('accepted','cancelled')) or
      (old.status='accepted' and new.status in ('preparing','cancelled')) or
      (old.status='preparing' and new.status in ('ready','cancelled')) or
      (old.status='ready' and new.status in ('out_for_delivery','cancelled')) or
      (old.status='out_for_delivery' and new.status='delivered')) then
      raise exception 'Invalid order status transition: % -> %',old.status,new.status using errcode='23514';
    end if;
    if new.status='out_for_delivery' and
      ((new.delivery_driver_type='platform' and new.driver_id is null) or
       (new.delivery_driver_type='store' and new.store_driver_id is null)) then
      raise exception 'Assign a driver of the selected type before delivery starts' using errcode='23514';
    end if;
    if new.status='accepted' and new.accepted_at is null then new.accepted_at:=now(); end if;
    if new.status='out_for_delivery' and new.driver_pickup_confirmed_at is null then new.driver_pickup_confirmed_at:=now(); end if;
    if new.status='delivered' and new.delivered_at is null then new.delivered_at:=now(); end if;
    if new.status='delivered' and new.driver_delivery_completed_at is null then new.driver_delivery_completed_at:=now(); end if;
  end if;
  return new;
end;
$$;

create or replace function public.guard_order_delivery_assignment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if (new.delivery_driver_type is distinct from old.delivery_driver_type or new.store_driver_id is distinct from old.store_driver_id)
    and coalesce(current_setting('matjark.driver_assignment_rpc',true),'')<>'on' then
    raise exception 'Delivery driver type and assignment must use the authorized workflow' using errcode='42501';
  end if;
  return new;
end;
$$;
drop trigger if exists orders_guard_delivery_assignment on public.orders;
create trigger orders_guard_delivery_assignment before update on public.orders
  for each row execute function public.guard_order_delivery_assignment();

create or replace function public.get_vendor_available_drivers(p_order_id uuid)
returns table(driver_id uuid,full_name text,avatar_url text,vehicle_type text,vehicle_model text,work_areas text[],last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  raise exception 'Platform driver distribution is managed by the platform' using errcode='42501';
end;
$$;
create or replace function public.get_vendor_available_drivers_for_store(p_vendor_id uuid)
returns table(driver_id uuid,full_name text,avatar_url text,vehicle_type text,vehicle_model text,work_areas text[],last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  raise exception 'Platform drivers are not assignable by stores' using errcode='42501';
end;
$$;
revoke all on function public.get_vendor_available_drivers(uuid) from public,anon,authenticated;
revoke all on function public.get_vendor_available_drivers_for_store(uuid) from public,anon,authenticated;
revoke all on function public.get_vendor_driver_activity(uuid) from public,anon,authenticated;

revoke all on function public.advance_platform_driver_dispatch(uuid) from public,anon,authenticated;
revoke all on function public.dispatch_platform_order_after_insert() from public,anon,authenticated;
revoke all on function public.snapshot_vendor_delivery_driver_mode() from public,anon,authenticated;
revoke all on function public.handle_cancelled_platform_delivery() from public,anon,authenticated;
revoke all on function public.guard_order_delivery_assignment() from public,anon,authenticated;
revoke all on function public.set_vendor_delivery_driver_mode(uuid,text) from public,anon;
revoke all on function public.save_vendor_store_driver(uuid,text,text,text,text,text,uuid) from public,anon;
revoke all on function public.set_vendor_store_driver_active(uuid,uuid,boolean) from public,anon;
revoke all on function public.get_vendor_store_drivers(uuid) from public,anon;
revoke all on function public.get_vendor_delivery_activity(uuid) from public,anon;
revoke all on function public.get_order_store_driver_public_details(uuid) from public,anon;
revoke all on function public.assign_store_driver_to_order(uuid,uuid) from public,anon;
revoke all on function public.get_my_platform_driver_offers() from public,anon;
revoke all on function public.respond_to_platform_driver_offer(uuid,text) from public,anon;
revoke all on function public.process_expired_platform_driver_offers(integer) from public,anon,authenticated;
revoke all on function public.get_platform_driver_manual_queue() from public,anon;
grant execute on function public.set_vendor_delivery_driver_mode(uuid,text) to authenticated;
grant execute on function public.save_vendor_store_driver(uuid,text,text,text,text,text,uuid) to authenticated;
grant execute on function public.set_vendor_store_driver_active(uuid,uuid,boolean) to authenticated;
grant execute on function public.get_vendor_store_drivers(uuid) to authenticated;
grant execute on function public.get_vendor_delivery_activity(uuid) to authenticated;
grant execute on function public.get_order_store_driver_public_details(uuid) to authenticated;
grant execute on function public.assign_store_driver_to_order(uuid,uuid) to authenticated;
grant execute on function public.get_my_platform_driver_offers() to authenticated;
grant execute on function public.respond_to_platform_driver_offer(uuid,text) to authenticated;
grant execute on function public.get_platform_driver_manual_queue() to authenticated;

do $$
declare v_job_id bigint;
begin
  select jobid into v_job_id from cron.job where jobname='matjark-platform-driver-offer-expiry';
  if v_job_id is null then
    perform cron.schedule('matjark-platform-driver-offer-expiry','10 seconds',
      'select public.process_expired_platform_driver_offers(100);');
  else
    perform cron.alter_job(v_job_id,schedule=>'10 seconds',
      command=>'select public.process_expired_platform_driver_offers(100);',active=>true);
  end if;
end $$;

do $$
begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='driver_delivery_offers') then
      alter publication supabase_realtime add table public.driver_delivery_offers;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='platform_delivery_dispatches') then
      alter publication supabase_realtime add table public.platform_delivery_dispatches;
    end if;
  end if;
end $$;

commit;
