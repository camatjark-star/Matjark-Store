-- A private, moderated marketplace for personal second-hand listings.
-- Listings deliberately have no relationship to vendors, inventory, orders, or commissions.

alter table public.staff_permission_grants
  drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants
  add constraint staff_permission_grants_permission_key_check check (permission_key in (
    'catalog.manage','orders.manage','customers.manage','stores.manage','dashboard.view','reports.view',
    'payments.manage','marketing.manage','inventory.manage','shipping.manage','notifications.manage',
    'activity.read','system.manage','support.manage','commissions.manage','settlements.manage','used_listings.manage'
  ));

create or replace function public.has_staff_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
  select case
    when public.current_app_role()='super_admin'::public.user_role then true
    when public.current_app_role()<>'admin'::public.user_role then false
    when p_permission not in ('catalog.manage','orders.manage','customers.manage','stores.manage','dashboard.view',
      'reports.view','payments.manage','marketing.manage','inventory.manage','shipping.manage','notifications.manage',
      'activity.read','system.manage','support.manage','commissions.manage','settlements.manage','used_listings.manage') then false
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id=auth.uid()),false) then true
    else exists(select 1 from public.staff_permission_grants g where g.profile_id=auth.uid() and g.permission_key=p_permission)
  end;
$$;
revoke all on function public.has_staff_permission(text) from public,anon;
grant execute on function public.has_staff_permission(text) to authenticated;

create or replace function public.get_my_staff_permissions()
returns text[] language sql stable security definer set search_path='' as $$
  select case
    when public.current_app_role()='super_admin'::public.user_role then array['*']::text[]
    when public.current_app_role()<>'admin'::public.user_role then array[]::text[]
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id=auth.uid()),false) then array['*']::text[]
    else coalesce((select array_agg(g.permission_key order by g.permission_key) from public.staff_permission_grants g where g.profile_id=auth.uid()),array[]::text[])
  end;
$$;
revoke all on function public.get_my_staff_permissions() from public,anon;
grant execute on function public.get_my_staff_permissions() to authenticated;

create or replace function public.set_staff_permissions(p_profile_id uuid,p_full_access boolean,p_permission_keys text[] default array[]::text[])
returns boolean language plpgsql security definer set search_path='' as $$
declare v_keys text[]:=coalesce(p_permission_keys,array[]::text[]);
begin
  if public.current_app_role()<>'super_admin'::public.user_role then raise exception 'Only the application owner can manage staff permissions' using errcode='42501'; end if;
  if p_profile_id is null or p_profile_id=auth.uid() then raise exception 'Invalid staff account' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) x where x not in ('catalog.manage','orders.manage','customers.manage','stores.manage','dashboard.view','reports.view','payments.manage','marketing.manage','inventory.manage','shipping.manage','notifications.manage','activity.read','system.manage','support.manage','commissions.manage','settlements.manage','used_listings.manage')) then raise exception 'Unsupported staff permission' using errcode='22023'; end if;
  if p_full_access and cardinality(v_keys)>0 then raise exception 'Full access cannot include scoped permission values' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) x group by x having count(*)>1) then raise exception 'Duplicate staff permissions are not allowed' using errcode='22023'; end if;
  perform 1 from public.profiles where id=p_profile_id and role='admin'::public.user_role for update;
  if not found then raise exception 'Staff account not found' using errcode='P0002'; end if;
  delete from public.staff_permission_grants where profile_id=p_profile_id;
  update public.profiles set staff_permissions_enforced=not p_full_access,updated_at=now() where id=p_profile_id;
  if not p_full_access and cardinality(v_keys)>0 then insert into public.staff_permission_grants(profile_id,permission_key,granted_by) select p_profile_id,x,auth.uid() from unnest(v_keys) x; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'staff_permissions_updated','profile',p_profile_id,jsonb_build_object('full_access',p_full_access,'permissions',v_keys));
  return true;
end $$;
revoke all on function public.set_staff_permissions(uuid,boolean,text[]) from public,anon;
grant execute on function public.set_staff_permissions(uuid,boolean,text[]) to authenticated;

create table public.used_listing_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,50}$'),
  name jsonb not null check (jsonb_typeof(name)='object'),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.used_listing_categories(slug,name,sort_order) values
  ('electronics','{"ar":"إلكترونيات","en":"Electronics"}',1),
  ('home','{"ar":"المنزل والأثاث","en":"Home & furniture"}',2),
  ('fashion','{"ar":"أزياء وإكسسوارات","en":"Fashion & accessories"}',3),
  ('vehicles','{"ar":"سيارات ومركبات","en":"Vehicles"}',4),
  ('sports','{"ar":"رياضة وهوايات","en":"Sports & hobbies"}',5),
  ('books','{"ar":"كتب وتعليم","en":"Books & learning"}',6),
  ('other','{"ar":"أخرى","en":"Other"}',7)
on conflict(slug) do nothing;

create table public.used_market_settings (
  singleton boolean primary key default true check (singleton),
  listing_duration_days integer not null default 90 check (listing_duration_days between 7 and 180),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.used_market_settings(singleton) values(true) on conflict(singleton) do nothing;

create table public.used_listings (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  category_id uuid not null references public.used_listing_categories(id) on delete restrict,
  title text not null check (length(btrim(title)) between 3 and 160),
  description text not null check (length(btrim(description)) between 10 and 5000),
  price numeric(12,2) not null check (price > 0 and price <= 100000000),
  contact_phone text not null check (contact_phone ~ '^\+[1-9][0-9]{7,14}$'),
  contact_phone_consent_at timestamptz not null,
  condition text not null check (condition in ('like_new','very_good','good','needs_repair','new')),
  brand text check (brand is null or length(brand) <= 100),
  model text check (model is null or length(model) <= 100),
  location text check (location is null or length(location) <= 120),
  contact_method text not null default 'phone' check (contact_method in ('phone','in_app','both')),
  status text not null default 'pending' check (status in ('pending','published','rejected','paused','sold','suspended','expired')),
  rejection_reason text check (rejection_reason is null or length(rejection_reason) <= 1000),
  featured boolean not null default false,
  view_count bigint not null default 0 check (view_count >= 0),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  published_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index used_listings_public_feed_idx on public.used_listings(status,featured desc,created_at desc);
create index used_listings_owner_idx on public.used_listings(owner_id,created_at desc);
create index used_listings_category_idx on public.used_listings(category_id,status,created_at desc);
create index used_listings_price_idx on public.used_listings(price) where status='published';
create index used_listings_expiry_idx on public.used_listings(expires_at) where status='published' and expires_at is not null;

create table public.used_listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.used_listings(id) on delete cascade,
  storage_path text not null unique,
  is_primary boolean not null default false,
  sort_order integer not null default 0 check (sort_order between 0 and 7),
  created_at timestamptz not null default now()
);
create index used_listing_images_listing_idx on public.used_listing_images(listing_id,is_primary desc,sort_order);
create unique index used_listing_one_primary_idx on public.used_listing_images(listing_id) where is_primary;

create table public.used_listing_inquiries (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.used_listings(id) on delete cascade,
  seller_id uuid not null references public.profiles(id) on delete cascade,
  buyer_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(listing_id,buyer_id),
  check (seller_id<>buyer_id)
);
create index used_listing_inquiries_seller_idx on public.used_listing_inquiries(seller_id,updated_at desc);
create index used_listing_inquiries_buyer_idx on public.used_listing_inquiries(buyer_id,updated_at desc);

create table public.used_listing_messages (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.used_listing_inquiries(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index used_listing_messages_thread_idx on public.used_listing_messages(inquiry_id,created_at);

create table public.used_listing_reports (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.used_listings(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('misleading','prohibited','scam','duplicate','other')),
  details text check (details is null or length(details) <= 1500),
  status text not null default 'open' check (status in ('open','reviewing','resolved','dismissed')),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(listing_id,reporter_id)
);
create index used_listing_reports_status_idx on public.used_listing_reports(status,created_at desc);

create table public.used_listing_status_history (
  id bigint generated always as identity primary key,
  listing_id uuid not null references public.used_listings(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  old_status text,
  new_status text not null,
  note text,
  created_at timestamptz not null default now()
);
create index used_listing_history_listing_idx on public.used_listing_status_history(listing_id,created_at desc);

alter table public.used_listing_categories enable row level security;
alter table public.used_market_settings enable row level security;
alter table public.used_listings enable row level security;
alter table public.used_listing_images enable row level security;
alter table public.used_listing_inquiries enable row level security;
alter table public.used_listing_messages enable row level security;
alter table public.used_listing_reports enable row level security;
alter table public.used_listing_status_history enable row level security;

revoke all on public.used_listing_categories,public.used_market_settings,public.used_listings,public.used_listing_images,
  public.used_listing_inquiries,public.used_listing_messages,public.used_listing_reports,public.used_listing_status_history from public,anon,authenticated;
grant select on public.used_listing_categories,public.used_listings,public.used_listing_images to anon,authenticated;
grant select,insert,update,delete on public.used_listings,public.used_listing_images to authenticated;
grant select on public.used_listing_inquiries,public.used_listing_messages,public.used_listing_reports,public.used_listing_status_history to authenticated;
grant select,insert,update on public.used_listing_categories to authenticated;
grant select on public.used_market_settings to authenticated;
grant usage,select on sequence public.used_listing_status_history_id_seq to authenticated;

create policy used_listing_categories_read on public.used_listing_categories for select to anon,authenticated using (is_active);
create policy used_listing_categories_manage on public.used_listing_categories for all to authenticated using (public.has_staff_permission('used_listings.manage')) with check (public.has_staff_permission('used_listings.manage'));
create policy used_market_settings_admin_read on public.used_market_settings for select to authenticated using (public.has_staff_permission('used_listings.manage'));
create policy used_listings_public_read on public.used_listings for select to anon,authenticated using (status='published' and (expires_at is null or expires_at>now()));
create policy used_listings_owner_read on public.used_listings for select to authenticated using (owner_id=auth.uid());
create policy used_listings_owner_insert on public.used_listings for insert to authenticated with check (owner_id=auth.uid() and public.is_active_account());
create policy used_listings_owner_update on public.used_listings for update to authenticated using (owner_id=auth.uid() and public.is_active_account()) with check (owner_id=auth.uid() and public.is_active_account());
create policy used_listings_admin_read on public.used_listings for select to authenticated using (public.has_staff_permission('used_listings.manage'));
create policy used_listings_owner_delete on public.used_listings for delete to authenticated using (owner_id=auth.uid() or public.has_staff_permission('used_listings.manage'));
create policy used_listing_images_public_read on public.used_listing_images for select to anon,authenticated using (
  exists(select 1 from public.used_listings l where l.id=listing_id and l.status='published' and (l.expires_at is null or l.expires_at>now()))
);
create policy used_listing_images_admin_read on public.used_listing_images for select to authenticated using (
  exists(select 1 from public.used_listings l where l.id=listing_id and public.has_staff_permission('used_listings.manage'))
);
create policy used_listing_images_owner_manage on public.used_listing_images for all to authenticated using (
  exists(select 1 from public.used_listings l where l.id=listing_id and l.owner_id=auth.uid() and public.is_active_account())
) with check (
  exists(select 1 from public.used_listings l where l.id=listing_id and l.owner_id=auth.uid() and public.is_active_account())
);
create policy used_listing_inquiries_participant_read on public.used_listing_inquiries for select to authenticated using (
  (seller_id=auth.uid() or buyer_id=auth.uid()) and public.is_active_account()
  or public.has_staff_permission('used_listings.manage')
);
create policy used_listing_messages_participant_read on public.used_listing_messages for select to authenticated using (
  exists(select 1 from public.used_listing_inquiries i where i.id=inquiry_id and (i.seller_id=auth.uid() or i.buyer_id=auth.uid()))
  or public.has_staff_permission('used_listings.manage')
);
create policy used_listing_reports_owner_read on public.used_listing_reports for select to authenticated using (reporter_id=auth.uid() or public.has_staff_permission('used_listings.manage'));
create policy used_listing_history_admin_read on public.used_listing_status_history for select to authenticated using (public.has_staff_permission('used_listings.manage'));

create or replace function public.guard_used_listing_write()
returns trigger language plpgsql security definer set search_path='' as $$
declare content_changed boolean:=false;
begin
  if tg_op='INSERT' then
    if not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
    if not exists(select 1 from public.used_listing_categories c where c.id=new.category_id and c.is_active) then raise exception 'Active category required' using errcode='22023'; end if;
    if (select count(*) from public.used_listings l where l.owner_id=auth.uid() and l.created_at>now()-interval '1 hour')>=5 then raise exception 'Listing rate limit exceeded' using errcode='54000'; end if;
    if exists(select 1 from public.used_listings l where l.owner_id=auth.uid() and lower(btrim(l.title))=lower(btrim(new.title)) and l.created_at>now()-interval '1 day') then raise exception 'Duplicate listing' using errcode='23505'; end if;
    new.owner_id:=auth.uid(); new.status:='pending'; new.featured:=false; new.view_count:=0;
    new.reviewed_by:=null; new.reviewed_at:=null; new.published_at:=null; new.expires_at:=null; new.rejection_reason:=null;
    return new;
  end if;
  if new.owner_id is distinct from old.owner_id then raise exception 'Listing owner cannot be changed' using errcode='42501'; end if;
  content_changed:=new.category_id is distinct from old.category_id or new.title is distinct from old.title or new.description is distinct from old.description
    or new.price is distinct from old.price or new.contact_phone is distinct from old.contact_phone or new.condition is distinct from old.condition or new.brand is distinct from old.brand
    or new.model is distinct from old.model or new.location is distinct from old.location or new.contact_method is distinct from old.contact_method;
  if auth.uid()=old.owner_id and current_setting('matjark.used_listing_action',true) is distinct from 'on' then
    if new.status is distinct from old.status or new.featured is distinct from old.featured or new.view_count is distinct from old.view_count
      or new.reviewed_by is distinct from old.reviewed_by or new.reviewed_at is distinct from old.reviewed_at
      or new.published_at is distinct from old.published_at or new.expires_at is distinct from old.expires_at
      or new.rejection_reason is distinct from old.rejection_reason then raise exception 'Use the authorized listing workflow' using errcode='42501'; end if;
    if content_changed then
      if not exists(select 1 from public.used_listing_categories c where c.id=new.category_id and c.is_active) then raise exception 'Active category required' using errcode='22023'; end if;
      new.status:='pending'; new.featured:=false; new.reviewed_by:=null; new.reviewed_at:=null; new.published_at:=null; new.expires_at:=null; new.rejection_reason:=null;
    end if;
  elsif current_setting('matjark.used_listing_action',true) is distinct from 'on' then
    raise exception 'Listing changes must use the moderation workflow' using errcode='42501';
  end if;
  new.updated_at:=now();
  return new;
end $$;
revoke all on function public.guard_used_listing_write() from public,anon,authenticated;
create trigger used_listings_guard_write before insert or update on public.used_listings for each row execute function public.guard_used_listing_write();

create or replace function public.guard_used_listing_image()
returns trigger language plpgsql security definer set search_path='' as $$
declare listing_owner uuid; image_count integer;
begin
  select l.owner_id into listing_owner from public.used_listings l where l.id=new.listing_id;
  if not found or listing_owner<>auth.uid() then raise exception 'Listing owner required' using errcode='42501'; end if;
  if new.storage_path not like listing_owner::text||'/'||new.listing_id::text||'/%' then raise exception 'Invalid image path' using errcode='42501'; end if;
  select count(*) into image_count from public.used_listing_images i where i.listing_id=new.listing_id and (tg_op='INSERT' or i.id<>new.id);
  if image_count>=8 then raise exception 'Maximum eight images per listing' using errcode='54000'; end if;
  return new;
end $$;
revoke all on function public.guard_used_listing_image() from public,anon,authenticated;
create trigger used_listing_images_guard_write before insert or update on public.used_listing_images for each row execute function public.guard_used_listing_image();

create or replace function public.record_used_listing_status_change()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.status is distinct from new.status then
    insert into public.used_listing_status_history(listing_id,actor_id,old_status,new_status,note)
      values(new.id,auth.uid(),old.status,new.status,new.rejection_reason);
  end if;
  return new;
end $$;
revoke all on function public.record_used_listing_status_change() from public,anon,authenticated;
create trigger used_listing_status_audit after update of status on public.used_listings for each row execute function public.record_used_listing_status_change();
create or replace function public.record_used_listing_initial_status()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.used_listing_status_history(listing_id,actor_id,old_status,new_status) values(new.id,auth.uid(),null,new.status);
  return new;
end $$;
revoke all on function public.record_used_listing_initial_status() from public,anon,authenticated;
create trigger used_listing_status_initial_audit after insert on public.used_listings for each row execute function public.record_used_listing_initial_status();

create or replace function public.mark_used_listing_images_changed()
returns trigger language plpgsql security definer set search_path='' as $$
declare target_listing uuid;
begin
  target_listing:=case when tg_op='DELETE' then old.listing_id else new.listing_id end;
  if current_setting('matjark.used_listing_action',true) is distinct from 'on'
     and exists(select 1 from public.used_listings l where l.id=target_listing and l.owner_id=auth.uid() and l.status<>'pending') then
    perform set_config('matjark.used_listing_action','on',true);
    update public.used_listings set status='pending',featured=false,reviewed_by=null,reviewed_at=null,published_at=null,expires_at=null,rejection_reason=null,updated_at=now() where id=target_listing;
  end if;
  return case when tg_op='DELETE' then old else new end;
end $$;
revoke all on function public.mark_used_listing_images_changed() from public,anon,authenticated;
create trigger used_listing_images_resubmit after insert or update or delete on public.used_listing_images for each row execute function public.mark_used_listing_images_changed();

create or replace function public.create_used_listing_inquiry(p_listing_id uuid,p_message text)
returns uuid language plpgsql security definer set search_path='' as $$
declare listing_row public.used_listings%rowtype; inquiry_id uuid; safe_body text:=left(btrim(coalesce(p_message,'')),2000);
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active sign-in required' using errcode='42501'; end if;
  if length(safe_body)<1 then raise exception 'Message is required' using errcode='22023'; end if;
  if (select count(*) from public.used_listing_inquiries i where i.buyer_id=auth.uid() and i.created_at>now()-interval '24 hours')>=20 then raise exception 'Inquiry rate limit exceeded' using errcode='54000'; end if;
  select * into listing_row from public.used_listings l where l.id=p_listing_id and l.status='published' and (l.expires_at is null or l.expires_at>now());
  if not found or listing_row.owner_id=auth.uid() then raise exception 'Listing is unavailable for inquiry' using errcode='P0002'; end if;
  insert into public.used_listing_inquiries(listing_id,seller_id,buyer_id) values(listing_row.id,listing_row.owner_id,auth.uid())
    on conflict(listing_id,buyer_id) do update set status='open',updated_at=now() returning id into inquiry_id;
  insert into public.used_listing_messages(inquiry_id,sender_id,body) values(inquiry_id,auth.uid(),safe_body);
  insert into public.notifications(user_id,title,body,category,recipient_role,data)
    select p.id,jsonb_build_object('ar','استفسار جديد عن إعلانك','en','New listing inquiry'),
      jsonb_build_object('ar','وصلك استفسار جديد عن: '||left(listing_row.title,100),'en','A buyer asked about: '||left(listing_row.title,100)),
      'important',p.role,jsonb_build_object('href','/used-market/inquiries/'||inquiry_id::text,'listing_id',listing_row.id,'inquiry_id',inquiry_id)
    from public.profiles p where p.id=listing_row.owner_id and p.is_active;
  return inquiry_id;
end $$;
revoke all on function public.create_used_listing_inquiry(uuid,text) from public,anon;
grant execute on function public.create_used_listing_inquiry(uuid,text) to authenticated;

create or replace function public.send_used_listing_message(p_inquiry_id uuid,p_message text)
returns uuid language plpgsql security definer set search_path='' as $$
declare thread public.used_listing_inquiries%rowtype; msg_id uuid; recipient uuid; safe_body text:=left(btrim(coalesce(p_message,'')),2000);
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active sign-in required' using errcode='42501'; end if;
  if length(safe_body)<1 then raise exception 'Message is required' using errcode='22023'; end if;
  select * into thread from public.used_listing_inquiries i where i.id=p_inquiry_id and (i.seller_id=auth.uid() or i.buyer_id=auth.uid()) for update;
  if not found then raise exception 'Inquiry not found' using errcode='P0002'; end if;
  if thread.status<>'open' then raise exception 'Inquiry is closed' using errcode='55000'; end if;
  if (select count(*) from public.used_listing_messages m where m.sender_id=auth.uid() and m.created_at>now()-interval '1 hour')>=40 then raise exception 'Message rate limit exceeded' using errcode='54000'; end if;
  if exists(select 1 from public.used_listings l where l.id=thread.listing_id and l.status='sold') then raise exception 'Listing is sold' using errcode='55000'; end if;
  recipient:=case when thread.seller_id=auth.uid() then thread.buyer_id else thread.seller_id end;
  insert into public.used_listing_messages(inquiry_id,sender_id,body) values(thread.id,auth.uid(),safe_body) returning id into msg_id;
  update public.used_listing_inquiries set updated_at=now() where id=thread.id;
  insert into public.notifications(user_id,title,body,category,recipient_role,data)
    select p.id,jsonb_build_object('ar','رسالة جديدة عن إعلان','en','New marketplace message'),
      jsonb_build_object('ar','لديك رسالة جديدة في استفسار سوق المستعمل','en','You have a new used-market message'),
      'important',p.role,jsonb_build_object('href','/used-market/inquiries/'||thread.id::text,'inquiry_id',thread.id)
    from public.profiles p where p.id=recipient and p.is_active;
  return msg_id;
end $$;
revoke all on function public.send_used_listing_message(uuid,text) from public,anon;
grant execute on function public.send_used_listing_message(uuid,text) to authenticated;

create or replace function public.report_used_listing(p_listing_id uuid,p_reason text,p_details text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare report_id uuid;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active sign-in required' using errcode='42501'; end if;
  if p_reason not in ('misleading','prohibited','scam','duplicate','other') then raise exception 'Invalid report reason' using errcode='22023'; end if;
  if not exists(select 1 from public.used_listings l where l.id=p_listing_id and l.status='published' and l.owner_id<>auth.uid()) then raise exception 'Listing is unavailable' using errcode='P0002'; end if;
  insert into public.used_listing_reports(listing_id,reporter_id,reason,details)
    values(p_listing_id,auth.uid(),p_reason,nullif(left(btrim(coalesce(p_details,'')),1500),'')) returning id into report_id;
  return report_id;
end $$;
revoke all on function public.report_used_listing(uuid,text,text) from public,anon;
grant execute on function public.report_used_listing(uuid,text,text) to authenticated;

create or replace function public.review_used_listing(p_listing_id uuid,p_status text,p_reason text default null,p_featured boolean default false)
returns boolean language plpgsql security definer set search_path='' as $$
declare item public.used_listings%rowtype; note text:=left(btrim(coalesce(p_reason,'')),1000); duration_days integer;
begin
  if not public.has_staff_permission('used_listings.manage') then raise exception 'Marketplace review permission required' using errcode='42501'; end if;
  if p_status not in ('published','rejected','suspended','paused','sold') then raise exception 'Invalid moderation status' using errcode='22023'; end if;
  if p_status='rejected' and note='' then raise exception 'A rejection reason is required' using errcode='22023'; end if;
  select * into item from public.used_listings where id=p_listing_id for update;
  if not found then raise exception 'Listing not found' using errcode='P0002'; end if;
  select listing_duration_days into duration_days from public.used_market_settings where singleton;
  perform set_config('matjark.used_listing_action','on',true);
  update public.used_listings set status=p_status,featured=(p_status='published' and p_featured),
    rejection_reason=case when p_status='rejected' then note else null end,
    reviewed_by=auth.uid(),reviewed_at=now(),published_at=case when p_status='published' then coalesce(published_at,now()) else null end,
    expires_at=case when p_status='published' then now()+make_interval(days=>duration_days) else null end,
    updated_at=now() where id=p_listing_id;
  if p_status='sold' then update public.used_listing_inquiries set status='closed',updated_at=now() where listing_id=p_listing_id and status='open'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'used_listing_'||p_status,'used_listing',p_listing_id,jsonb_build_object('reason',nullif(note,''),'featured',p_status='published' and p_featured));
  insert into public.notifications(user_id,title,body,category,recipient_role,data)
    select p.id,
      jsonb_build_object('ar',case p_status when 'published' then 'تمت الموافقة على إعلانك' when 'rejected' then 'لم تتم الموافقة على إعلانك' else 'تم تحديث حالة إعلانك' end,'en',case p_status when 'published' then 'Your listing was approved' when 'rejected' then 'Your listing was not approved' else 'Your listing status changed' end),
      jsonb_build_object('ar',case when p_status='rejected' then note else 'تم تحديث حالة الإعلان: '||item.title end,'en',case when p_status='rejected' then note else 'Listing status updated: '||item.title end),
      'important',p.role,jsonb_build_object('href','/used-market/my-listings','listing_id',p_listing_id)
    from public.profiles p where p.id=item.owner_id and p.is_active;
  return true;
end $$;
revoke all on function public.review_used_listing(uuid,text,text,boolean) from public,anon;
grant execute on function public.review_used_listing(uuid,text,text,boolean) to authenticated;

create or replace function public.set_used_listing_owner_status(p_listing_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare item public.used_listings%rowtype; duration_days integer;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active sign-in required' using errcode='42501'; end if;
  select * into item from public.used_listings where id=p_listing_id and owner_id=auth.uid() for update;
  if not found then raise exception 'Listing not found' using errcode='P0002'; end if;
  if p_status='paused' and item.status='published' and (item.expires_at is null or item.expires_at>now()) then
    perform set_config('matjark.used_listing_action','on',true);
    update public.used_listings set status='paused',featured=false,expires_at=null,updated_at=now() where id=item.id;
  elsif p_status='sold' and item.status in ('published','paused','pending') then
    perform set_config('matjark.used_listing_action','on',true);
    update public.used_listings set status='sold',featured=false,expires_at=null,updated_at=now() where id=item.id;
    update public.used_listing_inquiries set status='closed',updated_at=now() where listing_id=item.id and status='open';
  elsif p_status='pending' and (item.status in ('paused','rejected','suspended','expired') or (item.status='published' and item.expires_at<=now())) then
    select listing_duration_days into duration_days from public.used_market_settings where singleton;
    perform set_config('matjark.used_listing_action','on',true);
    update public.used_listings set status='pending',featured=false,rejection_reason=null,reviewed_by=null,reviewed_at=null,published_at=null,expires_at=now()+make_interval(days=>duration_days),updated_at=now() where id=item.id;
  else raise exception 'Invalid listing status change' using errcode='22023'; end if;
  return true;
end $$;
revoke all on function public.set_used_listing_owner_status(uuid,text) from public,anon;
grant execute on function public.set_used_listing_owner_status(uuid,text) to authenticated;

create or replace function public.record_used_listing_view(p_listing_id uuid)
returns void language sql security definer set search_path='' as $$
  update public.used_listings set view_count=view_count+1
  where id=p_listing_id and status='published' and owner_id is distinct from auth.uid() and (expires_at is null or expires_at>now());
$$;
revoke all on function public.record_used_listing_view(uuid) from public,anon;
grant execute on function public.record_used_listing_view(uuid) to anon,authenticated;

create or replace function public.expire_used_listings()
returns integer language plpgsql security definer set search_path='' as $$
declare expired_item record; expired_count integer:=0;
begin
  if not public.has_staff_permission('used_listings.manage') then raise exception 'Marketplace review permission required' using errcode='42501'; end if;
  for expired_item in update public.used_listings set status='expired',featured=false,updated_at=now()
    where status='published' and expires_at is not null and expires_at<=now()
    returning id,owner_id,title
  loop
    expired_count:=expired_count+1;
    insert into public.notifications(user_id,title,body,category,recipient_role,data)
      select p.id,jsonb_build_object('ar','انتهت صلاحية إعلانك','en','Your listing expired'),
        jsonb_build_object('ar','انتهت مدة عرض الإعلان: '||left(expired_item.title,100),'en','This listing expired: '||left(expired_item.title,100)),
        'important',p.role,jsonb_build_object('href','/used-market/my-listings','listing_id',expired_item.id)
      from public.profiles p where p.id=expired_item.owner_id and p.is_active;
  end loop;
  return expired_count;
end $$;
revoke all on function public.expire_used_listings() from public;
grant execute on function public.expire_used_listings() to authenticated;

create or replace function public.update_used_market_duration(p_days integer)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not public.has_staff_permission('used_listings.manage') then raise exception 'Marketplace review permission required' using errcode='42501'; end if;
  if p_days not between 7 and 180 then raise exception 'Duration must be between 7 and 180 days' using errcode='22023'; end if;
  update public.used_market_settings set listing_duration_days=p_days,updated_by=auth.uid(),updated_at=now() where singleton;
  insert into public.audit_logs(actor_id,action,entity_type,metadata) values(auth.uid(),'used_market_duration_updated','used_market_settings',jsonb_build_object('listing_duration_days',p_days));
  return true;
end $$;
revoke all on function public.update_used_market_duration(integer) from public,anon;
grant execute on function public.update_used_market_duration(integer) to authenticated;

create or replace function public.review_used_listing_report(p_report_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare report public.used_listing_reports%rowtype;
begin
  if not public.has_staff_permission('used_listings.manage') then raise exception 'Marketplace review permission required' using errcode='42501'; end if;
  if p_status not in ('reviewing','resolved','dismissed') then raise exception 'Invalid report status' using errcode='22023'; end if;
  update public.used_listing_reports set status=p_status,reviewed_by=auth.uid(),reviewed_at=now() where id=p_report_id returning * into report;
  if not found then raise exception 'Report not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata) values(auth.uid(),'used_listing_report_'||p_status,'used_listing_report',p_report_id,jsonb_build_object('listing_id',report.listing_id,'reason',report.reason));
  return true;
end $$;
revoke all on function public.review_used_listing_report(uuid,text) from public,anon;
grant execute on function public.review_used_listing_report(uuid,text) to authenticated;

create or replace function public.get_used_listing_seller(p_listing_id uuid)
returns table(full_name text) language sql stable security definer set search_path='' as $$
  select p.full_name from public.used_listings l join public.profiles p on p.id=l.owner_id
  where l.id=p_listing_id and l.status='published' and (l.expires_at is null or l.expires_at>now())
    and auth.uid() is not null and public.is_active_account()
    and exists(select 1 from public.used_listing_inquiries i where i.listing_id=l.id and i.buyer_id=auth.uid());
$$;
revoke all on function public.get_used_listing_seller(uuid) from public,anon;
grant execute on function public.get_used_listing_seller(uuid) to authenticated;

create or replace function public.get_used_listing_owner(p_owner_id uuid)
returns table(full_name text,email text,phone text) language sql stable security definer set search_path='' as $$
  select p.full_name,p.email,p.phone from public.profiles p where p.id=p_owner_id and public.has_staff_permission('used_listings.manage');
$$;
revoke all on function public.get_used_listing_owner(uuid) from public,anon;
grant execute on function public.get_used_listing_owner(uuid) to authenticated;

create or replace function public.get_used_listing_inquiry_details(p_inquiry_id uuid)
returns table(listing_id uuid,listing_title text,listing_status text,seller_id uuid,seller_name text,buyer_id uuid,buyer_name text)
language sql stable security definer set search_path='' as $$
  select i.listing_id,l.title,l.status,i.seller_id,s.full_name,i.buyer_id,b.full_name
  from public.used_listing_inquiries i join public.used_listings l on l.id=i.listing_id
    join public.profiles s on s.id=i.seller_id join public.profiles b on b.id=i.buyer_id
  where i.id=p_inquiry_id and (i.seller_id=auth.uid() or i.buyer_id=auth.uid()) and public.is_active_account();
$$;
revoke all on function public.get_used_listing_inquiry_details(uuid) from public,anon;
grant execute on function public.get_used_listing_inquiry_details(uuid) to authenticated;

create or replace function public.notify_used_listing_moderators()
returns trigger language plpgsql security definer set search_path='' as $$
declare staff_user record; alert_title jsonb; alert_body jsonb; target_href text;
begin
  if tg_table_name='used_listing_reports' then
    alert_title:=jsonb_build_object('ar','بلاغ جديد في سوق المستعمل','en','New used-market report');
    alert_body:=jsonb_build_object('ar','تم استلام بلاغ يحتاج إلى مراجعة','en','A new report needs review');
    target_href:='/admin/used-market?tab=reports';
  else
    alert_title:=jsonb_build_object('ar','إعلان جديد للمراجعة','en','New listing for review');
    alert_body:=jsonb_build_object('ar','إعلان جديد ينتظر موافقة الإدارة','en','A listing is waiting for staff review');
    target_href:='/admin/used-market?status=pending';
  end if;
  for staff_user in select p.id,p.role from public.profiles p where p.is_active and p.role in ('admin'::public.user_role,'super_admin'::public.user_role)
    and public.has_staff_permission_for_user(p.id,'used_listings.manage')
  loop
    insert into public.notifications(user_id,title,body,category,recipient_role,required_permission,data)
      values(staff_user.id,alert_title,alert_body,'admin_used_market',staff_user.role,'used_listings.manage',jsonb_build_object('href',target_href));
  end loop;
  return new;
end $$;
revoke all on function public.notify_used_listing_moderators() from public,anon,authenticated;

-- Check a permission for a target staff account without impersonating the current session.
create or replace function public.has_staff_permission_for_user(p_profile_id uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
  select case when p.role='super_admin'::public.user_role then true
    when p.role<>'admin'::public.user_role then false
    when not coalesce(p.staff_permissions_enforced,false) then true
    else exists(select 1 from public.staff_permission_grants g where g.profile_id=p.id and g.permission_key=p_permission)
  end from public.profiles p where p.id=p_profile_id and p.is_active
$$;
revoke all on function public.has_staff_permission_for_user(uuid,text) from public,anon,authenticated;
create trigger used_listing_new_moderation_alert after insert on public.used_listings for each row when (new.status='pending') execute function public.notify_used_listing_moderators();
create trigger used_listing_report_moderation_alert after insert on public.used_listing_reports for each row execute function public.notify_used_listing_moderators();

alter table public.notification_preferences drop constraint if exists notification_preferences_category_check;
alter table public.notification_preferences add constraint notification_preferences_category_check check(category in (
  'marketing_offers','order_updates','payment_updates','support_updates','important','used_market_updates',
  'merchant_orders','inventory','sales','finance','admin_orders','admin_merchants','admin_payments','admin_settlements',
  'admin_support','admin_inventory','admin_system','admin_used_market'
));
create or replace function public.guard_notification_preference()
returns trigger language plpgsql security definer set search_path='' as $$
declare app_role public.user_role;
begin
  select p.role into app_role from public.profiles p where p.id=new.user_id and p.is_active;
  if not found then raise exception 'Active account required' using errcode='42501'; end if;
  if new.category='marketing_offers' and app_role<>'customer'::public.user_role then raise exception 'Marketing preferences are customer-only' using errcode='42501'; end if;
  if app_role='customer'::public.user_role then
    if new.category not in ('marketing_offers','order_updates','payment_updates','support_updates','important','used_market_updates') then raise exception 'Preference category is not available to customers' using errcode='42501'; end if;
  elsif app_role='vendor'::public.user_role then
    if new.category not in ('merchant_orders','inventory','sales','finance','support_updates','important','used_market_updates') then raise exception 'Preference category is not available to merchants' using errcode='42501'; end if;
  elsif app_role in ('admin'::public.user_role,'super_admin'::public.user_role) then
    if new.category='admin_orders' and not public.has_staff_permission('orders.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_merchants' and not public.has_staff_permission('stores.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_payments' and not public.has_staff_permission('payments.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_settlements' and not public.has_staff_permission('settlements.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_support' and not public.has_staff_permission('support.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_inventory' and not public.has_staff_permission('inventory.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_system' and not public.has_staff_permission('system.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category='admin_used_market' and not public.has_staff_permission('used_listings.manage') then raise exception 'Permission required' using errcode='42501'; end if;
    if new.category not in ('admin_orders','admin_merchants','admin_payments','admin_settlements','admin_support','admin_inventory','admin_system','admin_used_market','important') then raise exception 'Preference category is not available to staff' using errcode='42501'; end if;
  else raise exception 'Unsupported account role' using errcode='42501'; end if;
  new.email_enabled:=false; new.updated_at:=now(); return new;
end $$;
revoke all on function public.guard_notification_preference() from public,anon,authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('used-listings','used-listings',false,5242880,array['image/jpeg','image/png','image/webp','image/avif'])
on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/jpeg','image/png','image/webp','image/avif'];
create policy used_listing_storage_public_read on storage.objects for select to anon,authenticated using (
  bucket_id='used-listings' and exists(select 1 from public.used_listing_images i join public.used_listings l on l.id=i.listing_id
    where i.storage_path=name and l.status='published' and (l.expires_at is null or l.expires_at>now()))
);
create policy used_listing_storage_admin_read on storage.objects for select to authenticated using (
  bucket_id='used-listings' and exists(select 1 from public.used_listing_images i join public.used_listings l on l.id=i.listing_id
    where i.storage_path=name and (l.owner_id=auth.uid() or public.has_staff_permission('used_listings.manage')))
);
create policy used_listing_storage_insert on storage.objects for insert to authenticated with check (
  bucket_id='used-listings' and (storage.foldername(name))[1]=auth.uid()::text
  and exists(select 1 from public.used_listings l where l.id=((storage.foldername(name))[2])::uuid and l.owner_id=auth.uid())
);
create policy used_listing_storage_update on storage.objects for update to authenticated using (
  bucket_id='used-listings' and (storage.foldername(name))[1]=auth.uid()::text
) with check(bucket_id='used-listings' and (storage.foldername(name))[1]=auth.uid()::text);
create policy used_listing_storage_delete on storage.objects for delete to authenticated using (
  bucket_id='used-listings' and (storage.foldername(name))[1]=auth.uid()::text
);
create policy used_listing_storage_admin_delete on storage.objects for delete to authenticated using (
  bucket_id='used-listings' and public.has_staff_permission('used_listings.manage')
  and exists(select 1 from public.used_listing_images i join public.used_listings l on l.id=i.listing_id where i.storage_path=name)
);
