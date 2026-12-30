-- Driver lifecycle and delivery operations. Existing orders.driver_id and
-- delivery_tracking are extended rather than replaced.

alter table public.orders
  add column if not exists driver_assignment_version integer not null default 0,
  add column if not exists driver_assigned_at timestamptz,
  add column if not exists driver_pickup_confirmed_at timestamptz,
  add column if not exists driver_delivery_completed_at timestamptz;

insert into public.app_settings(key, value)
values ('delivery.merchant_driver_management_enabled', 'false'::jsonb)
on conflict (key) do nothing;

create table if not exists public.driver_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 100),
  phone text not null check (char_length(btrim(phone)) between 7 and 30),
  phone_normalized text generated always as (
    case
      when regexp_replace(phone,'[^0-9]','','g') like '0020%' then '0' || substr(regexp_replace(phone,'[^0-9]','','g'),5)
      when regexp_replace(phone,'[^0-9]','','g') like '20%' and char_length(regexp_replace(phone,'[^0-9]','','g'))>10
        then '0' || substr(regexp_replace(phone,'[^0-9]','','g'),3)
      else regexp_replace(phone,'[^0-9]','','g')
    end
  ) stored,
  email text not null check (char_length(btrim(email)) between 3 and 320),
  governorate text not null check (char_length(btrim(governorate)) between 2 and 100),
  district text not null check (char_length(btrim(district)) between 2 and 100),
  home_address text not null check (char_length(btrim(home_address)) between 5 and 400),
  vehicle_type text not null check (vehicle_type in ('motorcycle','car','van','bicycle','other')),
  vehicle_model text not null check (char_length(btrim(vehicle_model)) between 1 and 100),
  plate_number text not null check (char_length(btrim(plate_number)) between 2 and 40),
  work_areas text[] not null default '{}',
  status text not null default 'pending' check (status in ('pending','needs_info','approved','rejected')),
  review_note text check (review_note is null or char_length(review_note) <= 1200),
  reviewed_by uuid references public.profiles(id) on delete set null,
  reviewed_at timestamptz,
  terms_version text not null,
  terms_accepted_at timestamptz not null,
  submission_version integer not null default 1 check (submission_version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists driver_applications_one_open_per_user
  on public.driver_applications(applicant_id)
  where status in ('pending','needs_info','approved');
create unique index if not exists driver_applications_one_open_per_phone
  on public.driver_applications(phone_normalized)
  where status in ('pending','needs_info','approved');
create index if not exists driver_applications_status_created_idx
  on public.driver_applications(status, created_at desc);

create table if not exists public.driver_documents (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.driver_applications(id) on delete cascade,
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  document_type text not null check (document_type in ('profile_photo','national_id','driving_license')),
  storage_path text not null unique,
  content_type text not null check (content_type in ('image/jpeg','image/png','image/webp','application/pdf')),
  file_size_bytes bigint not null check (file_size_bytes between 1 and 8388608),
  uploaded_at timestamptz not null default now(),
  unique(application_id, document_type)
);

create table if not exists public.driver_profiles (
  user_id uuid primary key references public.profiles(id) on delete restrict,
  application_id uuid not null unique references public.driver_applications(id) on delete restrict,
  phone text not null,
  governorate text not null,
  district text not null,
  home_address text not null,
  vehicle_type text not null check (vehicle_type in ('motorcycle','car','van','bicycle','other')),
  vehicle_model text not null,
  plate_number text not null,
  work_areas text[] not null default '{}',
  availability_status text not null default 'offline' check (availability_status in ('offline','available')),
  last_latitude double precision,
  last_longitude double precision,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((last_latitude is null and last_longitude is null) or
    (last_latitude between -90 and 90 and last_longitude between -180 and 180))
);
create index if not exists driver_profiles_availability_idx
  on public.driver_profiles(availability_status, last_seen_at desc);

create table if not exists public.driver_assignment_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  previous_driver_id uuid references public.profiles(id) on delete set null,
  new_driver_id uuid references public.profiles(id) on delete set null,
  actor_id uuid references public.profiles(id) on delete set null,
  assignment_version integer not null,
  created_at timestamptz not null default now(),
  check (previous_driver_id is distinct from new_driver_id)
);
create index if not exists driver_assignment_history_order_idx
  on public.driver_assignment_history(order_id, created_at desc);

create table if not exists public.driver_earnings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete restrict,
  driver_id uuid not null references public.profiles(id) on delete restrict,
  amount numeric(12,2) not null check (amount >= 0),
  currency text not null default 'EGP' check (currency = 'EGP'),
  status text not null default 'pending' check (status in ('pending','paid')),
  admin_note text check (admin_note is null or char_length(admin_note) <= 1000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists driver_earnings_driver_date_idx
  on public.driver_earnings(driver_id, created_at desc);

create table if not exists public.driver_ratings (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders(id) on delete cascade,
  driver_id uuid not null references public.profiles(id) on delete restrict,
  customer_id uuid not null references public.profiles(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (comment is null or char_length(comment) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists driver_ratings_driver_date_idx
  on public.driver_ratings(driver_id, created_at desc);

alter table public.driver_applications enable row level security;
alter table public.driver_documents enable row level security;
alter table public.driver_profiles enable row level security;
alter table public.driver_assignment_history enable row level security;
alter table public.driver_earnings enable row level security;
alter table public.driver_ratings enable row level security;

drop policy if exists driver_applications_related_read on public.driver_applications;
create policy driver_applications_related_read on public.driver_applications for select to authenticated
  using ((applicant_id = auth.uid() and public.is_active_account()) or public.has_staff_permission('drivers.manage'));

drop policy if exists driver_documents_related_read on public.driver_documents;
create policy driver_documents_related_read on public.driver_documents for select to authenticated
  using ((applicant_id = auth.uid() and public.is_active_account()) or public.has_staff_permission('drivers.manage'));

drop policy if exists driver_profiles_private_read on public.driver_profiles;
create policy driver_profiles_private_read on public.driver_profiles for select to authenticated
  using ((user_id = auth.uid() and public.is_active_account()) or public.has_staff_permission('drivers.manage'));

drop policy if exists driver_assignment_history_related_read on public.driver_assignment_history;
create policy driver_assignment_history_related_read on public.driver_assignment_history for select to authenticated
  using (
    public.has_staff_permission('drivers.manage')
    or new_driver_id = auth.uid()
    or previous_driver_id = auth.uid()
    or exists (select 1 from public.orders o where o.id = order_id and
      (o.customer_id = auth.uid() or public.owns_vendor(o.vendor_id)))
  );

drop policy if exists driver_earnings_related_read on public.driver_earnings;
create policy driver_earnings_related_read on public.driver_earnings for select to authenticated
  using (driver_id = auth.uid() or public.has_staff_permission('drivers.manage'));

drop policy if exists driver_ratings_related_read on public.driver_ratings;
create policy driver_ratings_related_read on public.driver_ratings for select to authenticated
  using (customer_id = auth.uid() or public.has_staff_permission('drivers.manage'));

drop policy if exists driver_ratings_customer_insert on public.driver_ratings;
create policy driver_ratings_customer_insert on public.driver_ratings for insert to authenticated
  with check (customer_id = auth.uid() and public.current_app_role()='customer'::public.user_role and public.is_active_account() and exists (
    select 1 from public.orders o where o.id = order_id and o.customer_id = auth.uid()
      and o.driver_id = driver_ratings.driver_id and o.status = 'delivered'
  ));

drop policy if exists merchant_delivery_setting_read on public.app_settings;
create policy merchant_delivery_setting_read on public.app_settings for select to authenticated
  using (key = 'delivery.merchant_driver_management_enabled'
    and public.current_app_role() = 'vendor'::public.user_role
    and public.is_active_account());

insert into storage.buckets(id, name, public, file_size_limit, allowed_mime_types)
values ('driver-documents','driver-documents',false,8388608,
  array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists driver_documents_storage_upload on storage.objects;
create policy driver_documents_storage_upload on storage.objects for insert to authenticated
  with check (bucket_id = 'driver-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and (storage.foldername(name))[2] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    and public.is_active_account());

drop policy if exists driver_documents_storage_read on storage.objects;
create policy driver_documents_storage_read on storage.objects for select to authenticated
  using (bucket_id = 'driver-documents' and (
    ((storage.foldername(name))[1] = auth.uid()::text and public.is_active_account())
    or public.has_staff_permission('drivers.manage')
  ));

drop policy if exists driver_documents_storage_orphan_cleanup on storage.objects;
create policy driver_documents_storage_orphan_cleanup on storage.objects for delete to authenticated
  using (bucket_id = 'driver-documents'
    and (storage.foldername(name))[1] = auth.uid()::text
    and not exists (select 1 from public.driver_documents d where d.storage_path = storage.objects.name));

grant select on public.driver_applications, public.driver_documents, public.driver_profiles,
  public.driver_assignment_history, public.driver_earnings, public.driver_ratings to authenticated;
grant insert on public.driver_ratings to authenticated;

alter table public.staff_permission_grants
  drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants
  add constraint staff_permission_grants_permission_key_check check (permission_key in (
    'catalog.manage','orders.manage','customers.manage','stores.manage','dashboard.view','reports.view',
    'payments.manage','marketing.manage','inventory.manage','shipping.manage','notifications.manage',
    'activity.read','system.manage','support.manage','commissions.manage','settlements.manage','used_listings.manage',
    'drivers.manage'
  ));

create or replace function public.has_staff_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
  select case
    when public.current_app_role() = 'super_admin'::public.user_role then true
    when public.current_app_role() <> 'admin'::public.user_role then false
    when p_permission not in ('catalog.manage','orders.manage','customers.manage','stores.manage','dashboard.view',
      'reports.view','payments.manage','marketing.manage','inventory.manage','shipping.manage','notifications.manage',
      'activity.read','system.manage','support.manage','commissions.manage','settlements.manage','used_listings.manage',
      'drivers.manage') then false
    -- Driver records and documents always require an explicit grant, even for a
    -- staff account that otherwise has legacy full access.
    when p_permission = 'drivers.manage' then exists (
      select 1 from public.staff_permission_grants g where g.profile_id = auth.uid() and g.permission_key = p_permission
    )
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false) then true
    else exists (select 1 from public.staff_permission_grants g where g.profile_id = auth.uid() and g.permission_key = p_permission)
  end;
$$;

create or replace function public.set_staff_permissions(
  p_profile_id uuid,
  p_full_access boolean,
  p_permission_keys text[] default array[]::text[]
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_keys text[] := coalesce(p_permission_keys,array[]::text[]);
begin
  if public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Only the application owner can manage staff permissions' using errcode='42501';
  end if;
  if p_profile_id is null or p_profile_id=auth.uid() then raise exception 'Invalid staff account' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) as requested(permission_key) where requested.permission_key not in (
    'catalog.manage','orders.manage','customers.manage','stores.manage','dashboard.view','reports.view',
    'payments.manage','marketing.manage','inventory.manage','shipping.manage','notifications.manage','activity.read',
    'system.manage','support.manage','commissions.manage','settlements.manage','used_listings.manage','drivers.manage')) then
    raise exception 'Unsupported staff permission' using errcode='22023';
  end if;
  if p_full_access and cardinality(v_keys)>0 then raise exception 'Full access cannot include scoped permission values' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) as requested(permission_key) group by requested.permission_key having count(*)>1) then raise exception 'Duplicate staff permissions are not allowed' using errcode='22023'; end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.role='admin'::public.user_role for update;
  if not found then raise exception 'Staff account not found' using errcode='P0002'; end if;
  delete from public.staff_permission_grants where profile_id=p_profile_id;
  update public.profiles set staff_permissions_enforced=not p_full_access,updated_at=now() where id=p_profile_id;
  if not p_full_access and cardinality(v_keys)>0 then
    insert into public.staff_permission_grants(profile_id,permission_key,granted_by)
      select p_profile_id,requested.permission_key,auth.uid() from unnest(v_keys) as requested(permission_key);
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'staff_permissions_updated','profile',p_profile_id,jsonb_build_object('full_access',p_full_access,'permissions',case when p_full_access then array[]::text[] else v_keys end));
  return true;
end;
$$;

create or replace function public.get_my_staff_permissions()
returns text[] language sql stable security definer set search_path='' as $$
  select case
    when public.current_app_role()='super_admin'::public.user_role then array['*']::text[]
    when public.current_app_role()<>'admin'::public.user_role then array[]::text[]
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id=auth.uid()),false)
      then array['catalog.manage','orders.manage','customers.manage','stores.manage','dashboard.view','reports.view',
        'payments.manage','marketing.manage','inventory.manage','shipping.manage','notifications.manage','activity.read',
        'system.manage','support.manage','commissions.manage','settlements.manage','used_listings.manage']::text[]
    else coalesce((select array_agg(g.permission_key order by g.permission_key) from public.staff_permission_grants g where g.profile_id=auth.uid()),array[]::text[])
  end;
$$;

drop policy if exists profiles_driver_manager_read on public.profiles;
create policy profiles_driver_manager_read on public.profiles for select to authenticated
  using (role='driver'::public.user_role and public.has_staff_permission('drivers.manage'));

drop policy if exists orders_driver_manager_related_read on public.orders;
create policy orders_driver_manager_related_read on public.orders for select to authenticated
  using (driver_id is not null and public.has_staff_permission('drivers.manage'));

create or replace function public.has_staff_permission_for_profile(p_profile_id uuid,p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
  select case
    when coalesce((select p.role from public.profiles p where p.id=p_profile_id),'customer')='super_admin'::public.user_role then true
    when coalesce((select p.role from public.profiles p where p.id=p_profile_id),'customer')<>'admin'::public.user_role then false
    when p_permission='drivers.manage' then exists(select 1 from public.staff_permission_grants g where g.profile_id=p_profile_id and g.permission_key=p_permission)
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id=p_profile_id),false) then true
    else exists(select 1 from public.staff_permission_grants g where g.profile_id=p_profile_id and g.permission_key=p_permission)
  end;
$$;

create or replace function public.protect_profile_role()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor_role public.user_role := public.current_app_role();
  approved_driver_change boolean := old.role='customer'::public.user_role and new.role='driver'::public.user_role
    and coalesce(current_setting('matjark.driver_approval',true),'')='on'
    and public.has_staff_permission('drivers.manage')
    and exists(select 1 from public.driver_applications a where a.applicant_id=old.id and a.status='approved');
begin
  if new.id is distinct from old.id then raise exception 'Profile identity cannot be changed' using errcode='42501'; end if;
  if new.role is distinct from old.role and auth.uid() is not null and not approved_driver_change
     and (actor_role<>'super_admin' or new.id=auth.uid() or old.role='super_admin'::public.user_role) then
    raise exception 'Only the application owner may change another non-owner role' using errcode='42501';
  end if;
  if new.staff_permissions_enforced is distinct from old.staff_permissions_enforced
     and auth.uid() is not null and actor_role <> 'super_admin' then
    raise exception 'Only the application owner may change staff permission mode' using errcode='42501';
  end if;
  if new.is_active is distinct from old.is_active and auth.uid() is not null then
    if new.id = auth.uid() or actor_role not in ('admin','super_admin')
      or (actor_role = 'admin' and old.role <> 'customer'::public.user_role
        and not (old.role = 'driver'::public.user_role
          and coalesce(current_setting('matjark.driver_status_rpc', true), '') = 'on'
          and public.has_staff_permission('drivers.manage')))
      or (old.role = 'driver'::public.user_role and not (
        coalesce(current_setting('matjark.driver_status_rpc', true), '') = 'on'
        and public.has_staff_permission('drivers.manage')))
      or (old.role = 'customer'::public.user_role
        and coalesce(current_setting('matjark.customer_status_rpc', true), '') <> 'on') then
      raise exception 'Account status changes must use the authorized account workflow' using errcode='42501';
    end if;
  end if;
  if actor_role = 'admin'
     and coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false)
     and old.role = 'customer'::public.user_role
      and not approved_driver_change
     and (to_jsonb(new) - array['full_name','phone','updated_at','is_active'])
         is distinct from (to_jsonb(old) - array['full_name','phone','updated_at','is_active']) then
    raise exception 'Scoped customer managers may only edit name and phone' using errcode='42501';
  end if;
  return new;
end;
$$;

create or replace function public.submit_driver_application(
  p_application_id uuid,
  p_full_name text,
  p_phone text,
  p_email text,
  p_governorate text,
  p_district text,
  p_home_address text,
  p_vehicle_type text,
  p_vehicle_model text,
  p_plate_number text,
  p_work_areas text[],
  p_documents jsonb,
  p_terms_accepted boolean
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_user_id uuid := auth.uid();
  v_role public.user_role;
  v_status text;
  v_application_id uuid := p_application_id;
  v_version integer;
  v_doc jsonb;
  v_document_type text;
  v_path text;
  v_content_type text;
  v_size bigint;
  v_seen text[] := array[]::text[];
begin
  if v_user_id is null or not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  select p.role into v_role from public.profiles p where p.id = v_user_id;
  if v_role <> 'customer'::public.user_role then raise exception 'Only customer accounts may apply as drivers' using errcode='42501'; end if;
  if lower(btrim(p_email)) is distinct from lower(coalesce(auth.jwt()->>'email','')) then raise exception 'Application email must match the signed-in account' using errcode='42501'; end if;
  if p_terms_accepted is distinct from true then raise exception 'Terms acceptance required' using errcode='22023'; end if;
  if char_length(btrim(p_full_name)) not between 2 and 100 or char_length(regexp_replace(p_phone, '[^0-9]', '', 'g')) not between 8 and 15
    or char_length(btrim(p_email)) not between 3 and 320 or char_length(btrim(p_governorate)) not between 2 and 100
    or char_length(btrim(p_district)) not between 2 and 100 or char_length(btrim(p_home_address)) not between 5 and 400
    or p_vehicle_type not in ('motorcycle','car','van','bicycle','other')
    or char_length(btrim(p_vehicle_model)) not between 1 and 100 or char_length(btrim(p_plate_number)) not between 2 and 40 then
    raise exception 'Invalid driver application fields' using errcode='22023';
  end if;
  if jsonb_typeof(p_documents) <> 'array' or jsonb_array_length(p_documents) <> 3 then
    raise exception 'Three driver documents are required' using errcode='22023';
  end if;
  if cardinality(coalesce(p_work_areas,array[]::text[]))>20 or exists(
    select 1 from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area) where char_length(btrim(areas.area)) not between 2 and 100
  ) then raise exception 'Invalid driver work areas' using errcode='22023'; end if;
  for v_doc in select value from jsonb_array_elements(p_documents) loop
    v_document_type := v_doc->>'document_type';
    v_path := v_doc->>'storage_path';
    v_content_type := v_doc->>'content_type';
    v_size := nullif(v_doc->>'file_size_bytes','')::bigint;
    if v_document_type not in ('profile_photo','national_id','driving_license') or v_document_type = any(v_seen)
      or v_path not like v_user_id::text || '/' || v_application_id::text || '/%'
      or v_content_type not in ('image/jpeg','image/png','image/webp','application/pdf')
      or v_size not between 1 and 8388608
      or not exists (select 1 from storage.objects o where o.bucket_id='driver-documents' and o.name=v_path and o.owner_id=v_user_id::text
        and coalesce(nullif(o.metadata->>'size','')::bigint,0)=v_size
        and coalesce(o.metadata->>'mimetype','')=v_content_type) then
      raise exception 'Invalid driver document upload' using errcode='22023';
    end if;
    v_seen := array_append(v_seen, v_document_type);
  end loop;
  if not ('profile_photo' = any(v_seen) and 'national_id' = any(v_seen) and 'driving_license' = any(v_seen)) then
    raise exception 'Required driver documents are missing' using errcode='22023';
  end if;

  select a.status, a.submission_version into v_status, v_version
    from public.driver_applications a where a.id = v_application_id and a.applicant_id = v_user_id for update;
  if found then
    if v_status <> 'needs_info' then raise exception 'Application cannot be edited in this state' using errcode='42501'; end if;
    update public.driver_applications set
      full_name=btrim(p_full_name), phone=btrim(p_phone), email=lower(btrim(p_email)), governorate=btrim(p_governorate),
       district=btrim(p_district), home_address=btrim(p_home_address), vehicle_type=p_vehicle_type,
       vehicle_model=btrim(p_vehicle_model), plate_number=btrim(p_plate_number), work_areas=coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),
      status='pending', review_note=null, reviewed_by=null, reviewed_at=null,
      terms_version='driver-application-v1', terms_accepted_at=now(), submission_version=v_version+1, updated_at=now()
      where id=v_application_id;
    delete from public.driver_documents where application_id=v_application_id;
  else
    insert into public.driver_applications(id,applicant_id,full_name,phone,email,governorate,district,home_address,
      vehicle_type,vehicle_model,plate_number,work_areas,terms_version,terms_accepted_at)
    values(v_application_id,v_user_id,btrim(p_full_name),btrim(p_phone),lower(btrim(p_email)),btrim(p_governorate),
      btrim(p_district),btrim(p_home_address),p_vehicle_type,btrim(p_vehicle_model),btrim(p_plate_number),
      coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),'driver-application-v1',now());
    v_version := 1;
  end if;
  for v_doc in select value from jsonb_array_elements(p_documents) loop
    insert into public.driver_documents(application_id,applicant_id,document_type,storage_path,content_type,file_size_bytes)
      values(v_application_id,v_user_id,v_doc->>'document_type',v_doc->>'storage_path',v_doc->>'content_type',(v_doc->>'file_size_bytes')::bigint);
  end loop;

  insert into public.notifications(user_id,title,body,category,recipient_role,required_permission,dedupe_key,data)
    select p.id, jsonb_build_object('ar','طلب انضمام سائق جديد','en','New driver application'),
      jsonb_build_object('ar','وصل طلب انضمام جديد لمراجعته.','en','A driver application is ready for review.'),
      'admin_system','admin'::public.user_role,'drivers.manage',
      'driver-application:' || v_application_id::text || ':' || v_version::text,
      jsonb_build_object('href','/admin/drivers/' || v_application_id::text,'application_id',v_application_id)
    from public.profiles p where p.role in ('admin'::public.user_role,'super_admin'::public.user_role) and p.is_active
      and public.has_staff_permission_for_profile(p.id,'drivers.manage')
    on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  return v_application_id;
end;
$$;

create or replace function public.review_driver_application(p_application_id uuid, p_action text, p_note text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_app public.driver_applications%rowtype;
  v_message text := nullif(btrim(p_note),'');
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then raise exception 'Driver management permission required' using errcode='42501'; end if;
  if p_action not in ('approve','reject','needs_info') or (p_action in ('reject','needs_info') and (v_message is null or char_length(v_message)>1200)) then
    raise exception 'Invalid driver application review' using errcode='22023';
  end if;
  select * into v_app from public.driver_applications where id=p_application_id for update;
  if not found or v_app.status not in ('pending','needs_info') then raise exception 'Driver application is not reviewable' using errcode='P0002'; end if;
  update public.driver_applications set
    status=case p_action when 'approve' then 'approved' when 'reject' then 'rejected' else 'needs_info' end,
    review_note=v_message, reviewed_by=auth.uid(), reviewed_at=now(), updated_at=now()
    where id=v_app.id;
  if p_action='approve' then
    perform set_config('matjark.driver_approval','on',true);
    update public.profiles set role='driver'::public.user_role, full_name=v_app.full_name, phone=v_app.phone, updated_at=now()
      where id=v_app.applicant_id and role='customer'::public.user_role and is_active;
    if not found then raise exception 'Applicant account is not eligible for approval' using errcode='42501'; end if;
    insert into public.driver_profiles(user_id,application_id,phone,governorate,district,home_address,vehicle_type,vehicle_model,plate_number,work_areas)
      values(v_app.applicant_id,v_app.id,v_app.phone,v_app.governorate,v_app.district,v_app.home_address,
        v_app.vehicle_type,v_app.vehicle_model,v_app.plate_number,v_app.work_areas);
  end if;
  insert into public.notifications(user_id,title,body,category,recipient_role,dedupe_key,data)
    values(v_app.applicant_id,
      jsonb_build_object('ar',case p_action when 'approve' then 'تم قبول طلب السائق' when 'reject' then 'تم رفض طلب السائق' else 'يرجى استكمال طلب السائق' end,'en',case p_action when 'approve' then 'Driver application approved' when 'reject' then 'Driver application declined' else 'More driver information is needed' end),
      jsonb_build_object('ar',coalesce(v_message,case when p_action='approve' then 'يمكنك الآن تسجيل الدخول إلى بوابة السائق.' else 'راجع حالة طلبك وإرشادات الإدارة.' end),'en',coalesce(v_message,case when p_action='approve' then 'You can now use the driver portal.' else 'Review your application status and admin notes.' end)),
      'important',case when p_action='approve' then 'driver'::public.user_role else 'customer'::public.user_role end,
      'driver-application-review:' || v_app.id::text || ':' || p_action || ':' || v_app.submission_version::text,
      jsonb_build_object('href',case when p_action='approve' then '/driver' else '/driver/register' end,'application_id',v_app.id));
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'driver_application_' || p_action,'driver_application',v_app.id,jsonb_build_object('applicant_id',v_app.applicant_id));
  return true;
end;
$$;

create or replace function public.set_driver_presence(p_available boolean, p_latitude double precision default null, p_longitude double precision default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not public.is_active_account() or public.current_app_role()<>'driver'::public.user_role
    or not exists(select 1 from public.driver_profiles d where d.user_id=auth.uid()) then
    raise exception 'Approved driver account required' using errcode='42501';
  end if;
  if p_available and (p_latitude is null or p_longitude is null or p_latitude not between -90 and 90 or p_longitude not between -180 and 180) then
    raise exception 'Valid current GPS coordinates are required to start work' using errcode='22023';
  end if;
  update public.driver_profiles set
    availability_status=case when p_available then 'available' else 'offline' end,
    last_latitude=case when p_available then p_latitude else null end,
    last_longitude=case when p_available then p_longitude else null end,
    last_seen_at=now(),updated_at=now()
    where user_id=auth.uid();
  return true;
end;
$$;

create or replace function public.update_driver_profile(
  p_phone text,p_governorate text,p_district text,p_home_address text,
  p_vehicle_type text,p_vehicle_model text,p_plate_number text,p_work_areas text[]
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_application_id uuid;
begin
  if not public.is_active_account() or public.current_app_role()<>'driver'::public.user_role then raise exception 'Approved driver account required' using errcode='42501'; end if;
  if char_length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g')) not between 8 and 15
    or char_length(btrim(coalesce(p_governorate,''))) not between 2 and 100
    or char_length(btrim(coalesce(p_district,''))) not between 2 and 100
    or char_length(btrim(coalesce(p_home_address,''))) not between 5 and 400
    or p_vehicle_type not in ('motorcycle','car','van','bicycle','other')
    or char_length(btrim(coalesce(p_vehicle_model,''))) not between 1 and 100
    or char_length(btrim(coalesce(p_plate_number,''))) not between 2 and 40
    or cardinality(coalesce(p_work_areas,array[]::text[]))>20
    or exists(select 1 from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area) where char_length(btrim(areas.area)) not between 2 and 100) then
    raise exception 'Invalid driver profile fields' using errcode='22023';
  end if;
  update public.driver_profiles set phone=btrim(p_phone),governorate=btrim(p_governorate),district=btrim(p_district),home_address=btrim(p_home_address),
    vehicle_type=p_vehicle_type,vehicle_model=btrim(p_vehicle_model),plate_number=btrim(p_plate_number),
    work_areas=coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),updated_at=now()
    where user_id=auth.uid() returning application_id into v_application_id;
  if not found then raise exception 'Driver profile not found' using errcode='P0002'; end if;
  update public.driver_applications set phone=btrim(p_phone),governorate=btrim(p_governorate),district=btrim(p_district),home_address=btrim(p_home_address),
    vehicle_type=p_vehicle_type,vehicle_model=btrim(p_vehicle_model),plate_number=btrim(p_plate_number),
    work_areas=coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),updated_at=now()
    where id=v_application_id and applicant_id=auth.uid() and status='approved';
  update public.profiles set phone=btrim(p_phone),updated_at=now() where id=auth.uid();
  return true;
end;
$$;

create or replace function public.admin_update_driver_profile(
  p_driver_id uuid,p_phone text,p_governorate text,p_district text,p_home_address text,
  p_vehicle_type text,p_vehicle_model text,p_plate_number text,p_work_areas text[]
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_application_id uuid;
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then raise exception 'Driver management permission required' using errcode='42501'; end if;
  if char_length(regexp_replace(coalesce(p_phone,''),'[^0-9]','','g')) not between 8 and 15
    or char_length(btrim(coalesce(p_governorate,''))) not between 2 and 100
    or char_length(btrim(coalesce(p_district,''))) not between 2 and 100
    or char_length(btrim(coalesce(p_home_address,''))) not between 5 and 400
    or p_vehicle_type not in ('motorcycle','car','van','bicycle','other')
    or char_length(btrim(coalesce(p_vehicle_model,''))) not between 1 and 100
    or char_length(btrim(coalesce(p_plate_number,''))) not between 2 and 40
    or cardinality(coalesce(p_work_areas,array[]::text[]))>20
    or exists(select 1 from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area) where char_length(btrim(areas.area)) not between 2 and 100) then
    raise exception 'Invalid driver profile fields' using errcode='22023';
  end if;
  update public.driver_profiles set phone=btrim(p_phone),governorate=btrim(p_governorate),district=btrim(p_district),home_address=btrim(p_home_address),
    vehicle_type=p_vehicle_type,vehicle_model=btrim(p_vehicle_model),plate_number=btrim(p_plate_number),
    work_areas=coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),updated_at=now()
    where user_id=p_driver_id returning application_id into v_application_id;
  if not found then raise exception 'Driver profile not found' using errcode='P0002'; end if;
  update public.driver_applications set phone=btrim(p_phone),governorate=btrim(p_governorate),district=btrim(p_district),home_address=btrim(p_home_address),
    vehicle_type=p_vehicle_type,vehicle_model=btrim(p_vehicle_model),plate_number=btrim(p_plate_number),
    work_areas=coalesce((select array_agg(distinct btrim(areas.area)) from unnest(coalesce(p_work_areas,array[]::text[])) as areas(area)),array[]::text[]),updated_at=now()
    where id=v_application_id and status='approved';
  update public.profiles set phone=btrim(p_phone),updated_at=now() where id=p_driver_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'driver_profile_updated','profile',p_driver_id,jsonb_build_object('application_id',v_application_id));
  return true;
end;
$$;

create or replace function public.assign_order_driver(p_order_id uuid, p_driver_id uuid default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_order public.orders%rowtype;
  v_vendor public.vendors%rowtype;
  v_driver public.driver_profiles%rowtype;
  v_old_driver uuid;
  v_version integer;
  v_merchant_enabled boolean;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  select coalesce((s.value='true'::jsonb),false) into v_merchant_enabled from public.app_settings s
    where s.key='delivery.merchant_driver_management_enabled';
  v_merchant_enabled := coalesce(v_merchant_enabled,false);
  select * into v_order from public.orders where id=p_order_id for update;
  if not found or v_order.admin_deleted_at is not null or v_order.status<>'ready' then raise exception 'Order is not eligible for driver assignment' using errcode='P0002'; end if;
  if public.current_app_role()='vendor'::public.user_role then
    if not v_merchant_enabled or not public.owns_vendor(v_order.vendor_id) then raise exception 'Merchant driver assignment is disabled or not permitted' using errcode='42501'; end if;
  elsif not public.has_staff_permission('drivers.manage') then
    raise exception 'Driver management permission required' using errcode='42501';
  end if;
  v_old_driver := v_order.driver_id;
  if v_old_driver is not distinct from p_driver_id then return true; end if;
  if p_driver_id is not null then
     select d.* into v_driver from public.driver_profiles d join public.profiles p on p.id=d.user_id
      where d.user_id=p_driver_id and p.role='driver'::public.user_role and p.is_active
        and d.availability_status='available' and d.last_seen_at > now()-interval '2 minutes';
    if not found then raise exception 'Driver is suspended, offline, stale, or unavailable' using errcode='42501'; end if;
    select * into v_vendor from public.vendors where id=v_order.vendor_id;
    if not exists(select 1 from unnest(v_driver.work_areas) area where lower(btrim(area)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region)))) then
      raise exception 'Driver does not cover this store area' using errcode='42501';
    end if;
    if exists(select 1 from public.orders o where o.driver_id=p_driver_id and o.id<>p_order_id and o.status in ('ready','out_for_delivery')) then
      raise exception 'Driver already has an active delivery' using errcode='23505';
    end if;
  end if;
  perform set_config('matjark.driver_assignment_rpc','on',true);
  update public.orders set driver_id=p_driver_id, driver_assignment_version=driver_assignment_version+1,
    driver_assigned_at=case when p_driver_id is null then null else now() end,
    driver_pickup_confirmed_at=null, driver_delivery_completed_at=null
    where id=p_order_id returning driver_assignment_version into v_version;
  insert into public.driver_assignment_history(order_id,previous_driver_id,new_driver_id,actor_id,assignment_version)
    values(p_order_id,v_old_driver,p_driver_id,auth.uid(),v_version);
  if v_old_driver is not null then
    insert into public.notifications(user_id,title,body,category,recipient_role,order_id,dedupe_key,data)
      values(v_old_driver,jsonb_build_object('ar','تغيير إسناد التوصيل','en','Delivery assignment changed'),
        jsonb_build_object('ar','تم تغيير سائق الطلب قبل بدء التوصيل.','en','The order driver was changed before delivery began.'),
        'order_updates','driver'::public.user_role,p_order_id,'driver-assignment-removed:'||p_order_id::text||':'||v_version::text,
        jsonb_build_object('order_id',p_order_id,'href','/driver/orders'))
      on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  end if;
  if p_driver_id is not null then
    insert into public.notifications(user_id,title,body,category,recipient_role,order_id,dedupe_key,data)
      values(p_driver_id,jsonb_build_object('ar','أُسند إليك طلب توصيل','en','A delivery was assigned to you'),
        jsonb_build_object('ar','افتح تفاصيل الطلب لمراجعة الاستلام والتسليم.','en','Open the order to review pickup and drop-off.'),
        'order_updates','driver'::public.user_role,p_order_id,'driver-assignment:'||p_order_id::text||':'||v_version::text,
        jsonb_build_object('order_id',p_order_id,'href','/driver/orders/'||p_order_id::text))
      on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'driver_assigned_to_order','order',p_order_id,jsonb_build_object('old_driver_id',v_old_driver,'new_driver_id',p_driver_id,'assignment_version',v_version));
  return true;
end;
$$;

create or replace function public.get_vendor_available_drivers(p_order_id uuid)
returns table(driver_id uuid, full_name text, avatar_url text, vehicle_type text, vehicle_model text, work_areas text[], last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare v_order public.orders%rowtype; v_vendor public.vendors%rowtype; v_enabled boolean;
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role then raise exception 'Merchant account required' using errcode='42501'; end if;
  select coalesce(s.value='true'::jsonb,false) into v_enabled from public.app_settings s where s.key='delivery.merchant_driver_management_enabled';
  if not coalesce(v_enabled,false) then raise exception 'Merchant driver assignment is disabled' using errcode='42501'; end if;
  select * into v_order from public.orders o where o.id=p_order_id and public.owns_vendor(o.vendor_id) and o.status='ready';
  if not found then raise exception 'Order is not eligible' using errcode='P0002'; end if;
  select * into v_vendor from public.vendors where id=v_order.vendor_id;
  return query
    select d.user_id,p.full_name,p.avatar_url,d.vehicle_type,d.vehicle_model,d.work_areas,d.last_seen_at
    from public.driver_profiles d join public.profiles p on p.id=d.user_id
    where p.role='driver'::public.user_role and p.is_active and d.availability_status='available'
      and d.last_seen_at > now()-interval '2 minutes'
      and exists(select 1 from unnest(d.work_areas) area where lower(btrim(area)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region))))
      and not exists(select 1 from public.orders active where active.driver_id=d.user_id and active.status in ('ready','out_for_delivery'))
    order by d.last_seen_at desc, p.full_name nulls last;
end;
$$;

create or replace function public.get_vendor_available_drivers_for_store(p_vendor_id uuid)
returns table(driver_id uuid,full_name text,avatar_url text,vehicle_type text,vehicle_model text,work_areas text[],last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare v_vendor public.vendors%rowtype; v_enabled boolean;
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or not public.owns_vendor(p_vendor_id) then
    raise exception 'Merchant account required' using errcode='42501';
  end if;
  select coalesce(s.value='true'::jsonb,false) into v_enabled from public.app_settings s where s.key='delivery.merchant_driver_management_enabled';
  if not coalesce(v_enabled,false) then raise exception 'Merchant driver assignment is disabled' using errcode='42501'; end if;
  select * into v_vendor from public.vendors where id=p_vendor_id;
  return query select d.user_id,p.full_name,p.avatar_url,d.vehicle_type,d.vehicle_model,d.work_areas,d.last_seen_at
    from public.driver_profiles d join public.profiles p on p.id=d.user_id
    where p.role='driver'::public.user_role and p.is_active and d.availability_status='available'
      and d.last_seen_at>now()-interval '2 minutes'
      and exists(select 1 from unnest(d.work_areas) as area(name) where lower(btrim(area.name)) in (lower(btrim(v_vendor.city)),lower(btrim(v_vendor.region))))
      and not exists(select 1 from public.orders active where active.driver_id=d.user_id and active.status in ('ready','out_for_delivery'))
    order by d.last_seen_at desc,p.full_name nulls last;
end;
$$;

create or replace function public.get_driver_available_for_admin()
returns table(driver_id uuid,full_name text,avatar_url text,vehicle_type text,vehicle_model text,work_areas text[],last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then raise exception 'Driver management permission required' using errcode='42501'; end if;
  return query select d.user_id,p.full_name,p.avatar_url,d.vehicle_type,d.vehicle_model,d.work_areas,d.last_seen_at
    from public.driver_profiles d join public.profiles p on p.id=d.user_id
    where p.role='driver'::public.user_role and p.is_active and d.availability_status='available'
      and d.last_seen_at>now()-interval '2 minutes'
      and not exists(select 1 from public.orders active where active.driver_id=d.user_id and active.status in ('ready','out_for_delivery'))
    order by d.last_seen_at desc,p.full_name nulls last;
end;
$$;

create or replace function public.get_driver_assignable_orders()
returns table(order_id uuid,order_number text,vendor_id uuid,store_name text,city text,region text,created_at timestamptz,driver_id uuid)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then raise exception 'Driver management permission required' using errcode='42501'; end if;
  return query select o.id,o.order_number,o.vendor_id,v.business_name,v.city,v.region,o.created_at,o.driver_id
    from public.orders o join public.vendors v on v.id=o.vendor_id
    where o.status='ready' and o.admin_deleted_at is null
    order by o.created_at asc limit 300;
end;
$$;

create or replace function public.get_vendor_driver_activity(p_vendor_id uuid)
returns table(order_id uuid, order_number text, order_status public.order_status, created_at timestamptz,
  driver_id uuid, driver_name text, driver_avatar_url text, vehicle_type text, vehicle_model text, last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare v_enabled boolean;
begin
  if not public.is_active_account() or public.current_app_role()<>'vendor'::public.user_role or not public.owns_vendor(p_vendor_id) then
    raise exception 'Merchant order access required' using errcode='42501';
  end if;
  select coalesce(s.value='true'::jsonb,false) into v_enabled from public.app_settings s where s.key='delivery.merchant_driver_management_enabled';
  if not coalesce(v_enabled,false) then raise exception 'Merchant driver assignment is disabled' using errcode='42501'; end if;
  return query select o.id,o.order_number,o.status,o.created_at,o.driver_id,p.full_name,p.avatar_url,d.vehicle_type,d.vehicle_model,d.last_seen_at
    from public.orders o left join public.driver_profiles d on d.user_id=o.driver_id
    left join public.profiles p on p.id=o.driver_id
    where o.vendor_id=p_vendor_id and o.status in ('ready','out_for_delivery','delivered')
    order by o.created_at desc limit 100;
end;
$$;

create or replace function public.get_order_driver_public_details(p_order_id uuid)
returns table(driver_id uuid, driver_name text, avatar_url text, phone text, vehicle_type text, vehicle_model text, last_seen_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare v_order public.orders%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  select * into v_order from public.orders o where o.id=p_order_id and o.driver_id is not null and o.status='out_for_delivery'
    and (o.customer_id=auth.uid() or o.driver_id=auth.uid() or public.owns_vendor(o.vendor_id) or public.has_staff_permission('drivers.manage'));
  if not found then return; end if;
  return query select p.id,p.full_name,p.avatar_url,p.phone,d.vehicle_type,d.vehicle_model,d.last_seen_at
    from public.driver_profiles d join public.profiles p on p.id=d.user_id
    where d.user_id=v_order.driver_id and p.role='driver'::public.user_role and p.is_active;
end;
$$;

create or replace function public.set_driver_account_active(p_driver_id uuid, p_is_active boolean, p_reason text default null)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then raise exception 'Driver management permission required' using errcode='42501'; end if;
  if p_reason is not null and char_length(p_reason)>1000 then raise exception 'Invalid reason' using errcode='22023'; end if;
  if not exists(select 1 from public.profiles p join public.driver_profiles d on d.user_id=p.id where p.id=p_driver_id and p.role='driver'::public.user_role) then
    raise exception 'Driver not found' using errcode='P0002';
  end if;
  if not p_is_active and exists(select 1 from public.orders o where o.driver_id=p_driver_id and o.status in ('ready','out_for_delivery')) then
    raise exception 'Reassign active deliveries before suspending this driver' using errcode='23514';
  end if;
  perform set_config('matjark.driver_status_rpc','on',true);
  update public.profiles set is_active=p_is_active, updated_at=now() where id=p_driver_id;
  if not p_is_active then update public.driver_profiles set availability_status='offline',last_latitude=null,last_longitude=null,updated_at=now() where user_id=p_driver_id; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),case when p_is_active then 'driver_reactivated' else 'driver_suspended' end,'profile',p_driver_id,jsonb_build_object('reason',p_reason));
  return true;
end;
$$;

create or replace function public.set_driver_earning(p_order_id uuid,p_amount numeric,p_status text,p_note text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_driver_id uuid; v_saved_driver_id uuid; v_changed integer;
begin
  if not public.is_active_account() or not public.has_staff_permission('drivers.manage') then raise exception 'Driver management permission required' using errcode='42501'; end if;
  if p_amount is null or p_amount<0 or p_amount>100000000 or p_amount<>round(p_amount,2) or p_status not in ('pending','paid') or (p_note is not null and char_length(p_note)>1000) then
    raise exception 'Invalid driver earning' using errcode='22023';
  end if;
  select driver_id into v_driver_id from public.orders where id=p_order_id and status='delivered' and driver_id is not null for update;
  if not found then raise exception 'Delivered order with an assigned driver required' using errcode='23514'; end if;
  insert into public.driver_earnings(order_id,driver_id,amount,status,admin_note,created_by,paid_at)
    values(p_order_id,v_driver_id,p_amount,p_status,nullif(btrim(p_note),''),auth.uid(),case when p_status='paid' then now() else null end)
    on conflict(order_id) do update set amount=excluded.amount,status=excluded.status,admin_note=excluded.admin_note,
      created_by=excluded.created_by,paid_at=case when excluded.status='paid' then coalesce(public.driver_earnings.paid_at,now()) else null end,updated_at=now()
      where public.driver_earnings.amount is distinct from excluded.amount
        or public.driver_earnings.status is distinct from excluded.status
        or public.driver_earnings.admin_note is distinct from excluded.admin_note
    returning driver_id into v_saved_driver_id;
  get diagnostics v_changed=row_count;
  if v_changed>0 then
    insert into public.notifications(user_id,title,body,category,recipient_role,order_id,dedupe_key,data)
      values(v_saved_driver_id,jsonb_build_object('ar','تم تحديث مستحقات التوصيل','en','Delivery earnings updated'),
        jsonb_build_object('ar','حدّثت الإدارة مستحقات طلب مكتمل.','en','Admin updated earnings for a completed delivery.'),
        'important','driver'::public.user_role,p_order_id,'driver-earning:'||p_order_id::text||':'||p_status||':'||to_char(now(),'YYYYMMDDHH24MISS'),
        jsonb_build_object('order_id',p_order_id,'href','/driver/earnings'))
      on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'driver_earning_updated','order',p_order_id,jsonb_build_object('driver_id',v_saved_driver_id,'amount',p_amount,'status',p_status));
  end if;
  return true;
end;
$$;

create or replace function public.rate_driver_for_order(p_order_id uuid, p_rating smallint, p_comment text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_driver_id uuid;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active customer account required' using errcode='42501'; end if;
  if p_rating not between 1 and 5 or (p_comment is not null and char_length(p_comment)>1000) then raise exception 'Invalid rating' using errcode='22023'; end if;
  select o.driver_id into v_driver_id from public.orders o where o.id=p_order_id and o.customer_id=auth.uid() and o.status='delivered' and o.driver_id is not null;
  if not found then raise exception 'Only a delivered order can be rated' using errcode='42501'; end if;
  insert into public.driver_ratings(order_id,driver_id,customer_id,rating,comment)
    values(p_order_id,v_driver_id,auth.uid(),p_rating,nullif(btrim(p_comment),''));
  return true;
end;
$$;

create or replace function public.get_my_driver_ratings()
returns table(rating smallint,comment text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  if public.current_app_role()='driver'::public.user_role then
    return query select r.rating,r.comment,r.created_at from public.driver_ratings r where r.driver_id=auth.uid() order by r.created_at desc limit 100;
  elsif public.has_staff_permission('drivers.manage') then
    return query select r.rating,r.comment,r.created_at from public.driver_ratings r order by r.created_at desc limit 500;
  else raise exception 'Driver management permission required' using errcode='42501';
  end if;
end;
$$;

create or replace function public.enforce_order_workflow()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor_is_admin boolean := public.is_admin();
  can_manage_orders boolean := public.has_staff_permission('orders.manage');
  can_review_payments boolean := public.has_staff_permission('payments.manage');
  payment_review_rpc boolean := coalesce(current_setting('matjark.payment_review_rpc',true),'')='on';
  trusted_payment_webhook boolean := payment_review_rpc and auth.role()='service_role';
  owns_order boolean := public.owns_vendor(old.vendor_id);
  actor_is_assigned_driver boolean := old.driver_id=auth.uid() and public.current_app_role()='driver'::public.user_role and public.is_active_account();
begin
  if new.payment_status is distinct from old.payment_status and not actor_is_admin
    and not (can_review_payments and payment_review_rpc) and not trusted_payment_webhook then
    raise exception 'Payment status can only be changed by an authorized payment review' using errcode='42501';
  end if;
  if can_manage_orders and not actor_is_admin
     and (to_jsonb(new)-array['status','accepted_at','delivered_at','updated_at','payment_status']) is distinct from (to_jsonb(old)-array['status','accepted_at','delivered_at','updated_at','payment_status']) then
    raise exception 'Scoped order managers may only change order status' using errcode='42501';
  end if;
  if new.driver_id is distinct from old.driver_id and coalesce(current_setting('matjark.driver_assignment_rpc',true),'')<>'on' then
    raise exception 'Driver assignments must use the authorized workflow' using errcode='42501';
  end if;
  if new.status is distinct from old.status then
    if not can_manage_orders and not owns_order and not actor_is_assigned_driver then raise exception 'Order management permission required' using errcode='42501'; end if;
    if actor_is_assigned_driver and not actor_is_admin and not owns_order then
      if not ((old.status='ready' and new.status='out_for_delivery') or (old.status='out_for_delivery' and new.status='delivered')) then
        raise exception 'Driver status transition is not allowed' using errcode='23514';
      end if;
    elsif new.status='refunded' then
      if not actor_is_admin
        or not (old.status in ('delivered','cancelled') and new.status='refunded')
        or not exists (
          select 1 from public.payments p
          where p.order_id=new.id
            and p.status='refunded'
            and nullif(btrim(p.raw_response ->> 'refund_reference'), '') is not null
        ) then
        raise exception 'Refunded status requires a recorded payment refund' using errcode='42501';
      end if;
    elsif old.status in ('delivered','cancelled','refunded') then
      raise exception 'Delivered, cancelled, and refunded orders cannot be reopened' using errcode='23514';
    elsif not (
      (old.status='pending' and new.status in ('accepted','cancelled')) or
      (old.status='accepted' and new.status in ('preparing','cancelled')) or
      (old.status='preparing' and new.status in ('ready','cancelled')) or
      (old.status='ready' and new.status in ('out_for_delivery','cancelled')) or
      (old.status='out_for_delivery' and new.status='delivered')
    ) then
      raise exception 'Invalid order status transition: % -> %', old.status, new.status using errcode='23514';
    end if;
    if new.status='out_for_delivery' and new.driver_id is null then raise exception 'Assign a driver before delivery starts' using errcode='23514'; end if;
    if new.status='accepted' and new.accepted_at is null then new.accepted_at:=now(); end if;
    if new.status='out_for_delivery' and new.driver_pickup_confirmed_at is null then new.driver_pickup_confirmed_at:=now(); end if;
    if new.status='delivered' and new.delivered_at is null then new.delivered_at:=now(); end if;
    if new.status='delivered' and new.driver_delivery_completed_at is null then new.driver_delivery_completed_at:=now(); end if;
  end if;
  return new;
end;
$$;

create or replace function public.transition_order_status(p_order_id uuid, p_status public.order_status)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  update public.orders set status=p_status where id=p_order_id;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
end;
$$;

revoke all on function public.has_staff_permission_for_profile(uuid,text) from public,anon,authenticated;
revoke all on function public.set_staff_permissions(uuid,boolean,text[]) from public,anon;
revoke all on function public.submit_driver_application(uuid,text,text,text,text,text,text,text,text,text,text[],jsonb,boolean) from public,anon;
revoke all on function public.review_driver_application(uuid,text,text) from public,anon;
revoke all on function public.set_driver_presence(boolean,double precision,double precision) from public,anon;
revoke all on function public.update_driver_profile(text,text,text,text,text,text,text,text[]) from public,anon;
revoke all on function public.admin_update_driver_profile(uuid,text,text,text,text,text,text,text,text[]) from public,anon;
revoke all on function public.assign_order_driver(uuid,uuid) from public,anon;
revoke all on function public.get_vendor_available_drivers(uuid) from public,anon;
revoke all on function public.get_vendor_available_drivers_for_store(uuid) from public,anon;
revoke all on function public.get_driver_available_for_admin() from public,anon;
revoke all on function public.get_driver_assignable_orders() from public,anon;
revoke all on function public.get_vendor_driver_activity(uuid) from public,anon;
revoke all on function public.get_order_driver_public_details(uuid) from public,anon;
revoke all on function public.set_driver_account_active(uuid,boolean,text) from public,anon;
revoke all on function public.set_driver_earning(uuid,numeric,text,text) from public,anon;
revoke all on function public.rate_driver_for_order(uuid,smallint,text) from public,anon;
revoke all on function public.get_my_driver_ratings() from public,anon;
grant execute on function public.submit_driver_application(uuid,text,text,text,text,text,text,text,text,text,text[],jsonb,boolean) to authenticated;
grant execute on function public.review_driver_application(uuid,text,text) to authenticated;
grant execute on function public.set_driver_presence(boolean,double precision,double precision) to authenticated;
grant execute on function public.update_driver_profile(text,text,text,text,text,text,text,text[]) to authenticated;
grant execute on function public.admin_update_driver_profile(uuid,text,text,text,text,text,text,text,text[]) to authenticated;
grant execute on function public.assign_order_driver(uuid,uuid) to authenticated;
grant execute on function public.get_vendor_available_drivers(uuid) to authenticated;
grant execute on function public.get_vendor_available_drivers_for_store(uuid) to authenticated;
grant execute on function public.get_driver_available_for_admin() to authenticated;
grant execute on function public.get_driver_assignable_orders() to authenticated;
grant execute on function public.get_vendor_driver_activity(uuid) to authenticated;
grant execute on function public.get_order_driver_public_details(uuid) to authenticated;
grant execute on function public.set_driver_account_active(uuid,boolean,text) to authenticated;
grant execute on function public.set_driver_earning(uuid,numeric,text,text) to authenticated;
grant execute on function public.rate_driver_for_order(uuid,smallint,text) to authenticated;
grant execute on function public.get_my_driver_ratings() to authenticated;
grant execute on function public.has_staff_permission(text) to authenticated;
grant execute on function public.get_my_staff_permissions() to authenticated;

do $$
begin
  if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='driver_profiles') then
    alter publication supabase_realtime add table public.driver_profiles;
  end if;
end $$;
