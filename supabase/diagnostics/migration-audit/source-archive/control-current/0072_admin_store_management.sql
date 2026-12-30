alter table public.vendors
  add column if not exists additional_phones text[] not null default array[]::text[],
  add column if not exists city text,
  add column if not exists region text,
  add column if not exists specialization text,
  add column if not exists social_links jsonb not null default '{}'::jsonb,
  add column if not exists settings jsonb not null default '{}'::jsonb;
grant select (additional_phones, city, region, specialization, social_links)
  on public.vendors to anon, authenticated;

create table if not exists public.admin_store_creation_requests (
  request_id uuid primary key,
  actor_id uuid not null references public.profiles(id),
  vendor_id uuid unique references public.vendors(id) on delete restrict,
  created_at timestamptz not null default now()
);
alter table public.admin_store_creation_requests enable row level security;
revoke all on public.admin_store_creation_requests from public, anon, authenticated;

create or replace function public.search_admin_store_owners(p_query text default '')
returns table(id uuid, full_name text, email text, phone text)
language plpgsql stable security definer set search_path = '' as $$
declare v_query text := left(btrim(coalesce(p_query, '')), 120);
begin
  if not public.has_staff_permission('stores.manage') then
    raise exception 'Store management permission required' using errcode = '42501';
  end if;
  return query
    select p.id, p.full_name, p.email, p.phone
    from public.profiles p
    where p.role = 'vendor'::public.user_role and p.is_active
      and (v_query = '' or lower(coalesce(p.full_name, '')) like '%' || lower(v_query) || '%'
        or lower(p.email) like '%' || lower(v_query) || '%'
        or coalesce(p.phone, '') like '%' || v_query || '%')
    order by p.full_name nulls last, p.email
    limit 50;
end;
$$;
revoke all on function public.search_admin_store_owners(text) from public, anon;
grant execute on function public.search_admin_store_owners(text) to authenticated;

create or replace function public.get_admin_store_details(p_vendor_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_store public.vendors%rowtype;
begin
  if not public.has_staff_permission('stores.manage') then
    raise exception 'Store management permission required' using errcode = '42501';
  end if;
  select * into v_store from public.vendors where id = p_vendor_id;
  if not found or (not public.is_admin() and v_store.status not in ('approved'::public.approval_status, 'pending'::public.approval_status)) then
    return null;
  end if;
  if public.is_admin() then
    return to_jsonb(v_store) || jsonb_build_object('owner_account', (
      select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.email, 'phone', p.phone)
      from public.profiles p where p.id = v_store.owner_id
    ));
  end if;
  return (to_jsonb(v_store) - array[
    'commercial_register','tax_number','national_id_front_url','national_id_back_url',
    'documents','settings','rejection_reason','approved_by'
  ]) || jsonb_build_object('owner_account', (
    select jsonb_build_object('id', p.id, 'full_name', p.full_name, 'email', p.email, 'phone', p.phone)
    from public.profiles p where p.id = v_store.owner_id
  ));
end;
$$;
revoke all on function public.get_admin_store_details(uuid) from public, anon;
grant execute on function public.get_admin_store_details(uuid) to authenticated;

create or replace function public.create_admin_store(
  p_request_id uuid, p_owner_id uuid, p_values jsonb, p_category_ids uuid[]
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
  v_owner public.profiles%rowtype;
  v_request public.admin_store_creation_requests%rowtype;
  v_vendor_id uuid;
  v_category_ids uuid[] := coalesce(p_category_ids, array[]::uuid[]);
  v_slug text;
begin
  if not public.has_staff_permission('stores.manage') then
    raise exception 'Store management permission required' using errcode = '42501';
  end if;
  if p_request_id is null or p_owner_id is null or jsonb_typeof(p_values) is distinct from 'object'
    or cardinality(v_category_ids) = 0 then
    raise exception 'Invalid store data' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_category_ids) as requested(category_id)
    group by requested.category_id having count(*) > 1
  ) then raise exception 'Duplicate store category' using errcode = '22023'; end if;

  insert into public.admin_store_creation_requests(request_id, actor_id)
    values(p_request_id, v_actor) on conflict (request_id) do nothing;
  select * into v_request
    from public.admin_store_creation_requests where request_id = p_request_id for update;
  if v_request.actor_id <> v_actor then
    raise exception 'Invalid store creation request' using errcode = '42501';
  end if;
  if v_request.vendor_id is not null then return v_request.vendor_id; end if;

  perform pg_advisory_xact_lock(hashtextextended(p_owner_id::text, 0));
  select * into v_owner from public.profiles
    where id = p_owner_id and role = 'vendor'::public.user_role and is_active for update;
  if not found or exists(select 1 from public.vendors where owner_id = p_owner_id) then
    raise exception 'The requested store owner is unavailable' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(v_category_ids) requested(category_id)
    left join public.categories c on c.id = requested.category_id
    where c.id is null or not c.is_active
  ) then raise exception 'All store categories must exist and be active' using errcode = '23514'; end if;
  if nullif(btrim(p_values->>'business_name'), '') is null
    or length(p_values->>'business_name') > 120
    or nullif(btrim(p_values->>'owner_name'), '') is null
    or length(p_values->>'owner_name') > 120
    or nullif(btrim(p_values->>'email'), '') is null
    or length(p_values->>'email') > 160
    or lower(btrim(p_values->>'email')) !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'
    or nullif(btrim(p_values->>'phone'), '') is null
    or length(p_values->>'phone') not between 6 and 30
    or btrim(p_values->>'phone') !~ '^[+0-9() -]+$'
    or nullif(btrim(p_values->>'store_address'), '') is null
    or length(p_values->>'store_address') > 240
    or nullif(btrim(p_values->>'commercial_register'), '') is null
    or length(p_values->>'commercial_register') > 80
    or nullif(btrim(p_values->>'tax_number'), '') is null
    or length(p_values->>'tax_number') > 80
    or coalesce(p_values->>'national_id_front_url', '') not like p_owner_id::text || '/stores/%'
    or coalesce(p_values->>'national_id_back_url', '') not like p_owner_id::text || '/stores/%'
    or position('..' in p_values->>'national_id_front_url') > 0
    or position('..' in p_values->>'national_id_back_url') > 0 then
    raise exception 'Required store data is invalid' using errcode = '22023';
  end if;
  if jsonb_typeof(coalesce(p_values->'additional_phones', '[]'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_values->'social_links', '{}'::jsonb)) <> 'object'
    or jsonb_typeof(coalesce(p_values->'settings', '{}'::jsonb)) <> 'object'
    or jsonb_typeof(coalesce(p_values->'documents', '[]'::jsonb)) <> 'array'
    or exists (
      select 1 from jsonb_array_elements_text(coalesce(p_values->'additional_phones', '[]'::jsonb)) as phones(phone)
      where length(phone) not between 6 and 30 or phone !~ '^[+0-9() -]+$'
    )
    or (nullif(p_values->>'latitude', '') is not null and (p_values->>'latitude')::numeric not between -90 and 90)
    or (nullif(p_values->>'longitude', '') is not null and (p_values->>'longitude')::numeric not between -180 and 180) then
    raise exception 'Store settings are invalid' using errcode = '22023';
  end if;

  v_vendor_id := gen_random_uuid();
  v_slug := 'store-' || left(v_vendor_id::text, 8);
  insert into public.vendors(
    id, owner_id, business_name, owner_name, phone, email, commercial_register, tax_number,
    category_id, store_address, latitude, longitude, national_id_front_url, national_id_back_url,
    logo_url, banner_url, documents, status, is_open, description, slug,
    additional_phones, city, region, specialization, social_links, settings
  ) values (
    v_vendor_id, p_owner_id, btrim(p_values->>'business_name'), btrim(p_values->>'owner_name'),
    btrim(p_values->>'phone'), lower(btrim(p_values->>'email')), btrim(p_values->>'commercial_register'),
    btrim(p_values->>'tax_number'), v_category_ids[1], btrim(p_values->>'store_address'),
    nullif(p_values->>'latitude', '')::numeric, nullif(p_values->>'longitude', '')::numeric,
    p_values->>'national_id_front_url', p_values->>'national_id_back_url',
    nullif(p_values->>'logo_url', ''), nullif(p_values->>'banner_url', ''),
    coalesce(p_values->'documents', '[]'::jsonb), 'pending'::public.approval_status, false,
    coalesce(p_values->'description', '{}'::jsonb), v_slug,
    array(select jsonb_array_elements_text(coalesce(p_values->'additional_phones', '[]'::jsonb))),
    nullif(btrim(p_values->>'city'), ''), nullif(btrim(p_values->>'region'), ''),
    nullif(btrim(p_values->>'specialization'), ''),
    coalesce(p_values->'social_links', '{}'::jsonb), coalesce(p_values->'settings', '{}'::jsonb)
  );
  insert into public.vendor_categories(vendor_id, category_id)
    select v_vendor_id, requested.category_id from unnest(v_category_ids) as requested(category_id);
  update public.admin_store_creation_requests set vendor_id = v_vendor_id where request_id = p_request_id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(v_actor, 'store_created', 'vendor', v_vendor_id,
      jsonb_build_object('owner_id', p_owner_id, 'category_ids', v_category_ids));
  return v_vendor_id;
end;
$$;
revoke all on function public.create_admin_store(uuid, uuid, jsonb, uuid[]) from public, anon;
grant execute on function public.create_admin_store(uuid, uuid, jsonb, uuid[]) to authenticated;

create or replace function public.enforce_scoped_store_fields()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if public.current_app_role() = 'admin'::public.user_role
    and coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false)
    and public.has_staff_permission('stores.manage') and not public.is_admin() then
    if old.status not in ('approved'::public.approval_status, 'pending'::public.approval_status) then
      raise exception 'Scoped store staff may only edit approved or pending stores' using errcode = '42501';
    end if;
    if (to_jsonb(new) - array[
      'business_name','owner_name','slug','description','phone','email','additional_phones',
      'store_address','city','region','latitude','longitude','logo_url','banner_url',
      'specialization','social_links','category_id','is_open','updated_at'
    ]) is distinct from (to_jsonb(old) - array[
      'business_name','owner_name','slug','description','phone','email','additional_phones',
      'store_address','city','region','latitude','longitude','logo_url','banner_url',
      'specialization','social_links','category_id','is_open','updated_at'
    ]) then
      raise exception 'Scoped store staff may only edit public store details and availability' using errcode = '42501';
    end if;
    if new.category_id is distinct from old.category_id and (new.category_id is null or not exists(
      select 1 from public.vendor_categories vc where vc.vendor_id = new.id and vc.category_id = new.category_id
    )) then raise exception 'Primary store category must be assigned to the store' using errcode = '23514'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_scoped_store_fields() from public, anon, authenticated;

drop policy if exists vendors_staff_operational_read on public.vendors;
create policy vendors_staff_operational_read on public.vendors for select to authenticated
  using (
    public.has_staff_permission('stores.manage')
    and status in ('approved'::public.approval_status, 'pending'::public.approval_status)
  );
drop policy if exists vendors_staff_operational_update on public.vendors;
create policy vendors_staff_operational_update on public.vendors for update to authenticated
  using (
    public.has_staff_permission('stores.manage')
    and status in ('approved'::public.approval_status, 'pending'::public.approval_status)
  )
  with check (
    public.has_staff_permission('stores.manage')
    and status in ('approved'::public.approval_status, 'pending'::public.approval_status)
  );

drop policy if exists vendor_categories_admin_write on public.vendor_categories;
create policy vendor_categories_admin_write on public.vendor_categories for all to authenticated
  using (
    public.is_admin()
    or (
      public.has_staff_permission('stores.manage')
      and exists (
        select 1 from public.vendors v
        where v.id = vendor_categories.vendor_id
          and v.status in ('approved'::public.approval_status, 'pending'::public.approval_status)
      )
    )
  )
  with check (
    public.is_admin()
    or (
      public.has_staff_permission('stores.manage')
      and exists (
        select 1 from public.vendors v
        where v.id = vendor_categories.vendor_id
          and v.status in ('approved'::public.approval_status, 'pending'::public.approval_status)
      )
    )
  );

create or replace function public.update_admin_store_details(
  p_vendor_id uuid, p_values jsonb, p_category_ids uuid[], p_owner_id uuid default null
)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_store public.vendors%rowtype;
  v_updated public.vendors%rowtype;
  v_category_ids uuid[] := coalesce(p_category_ids, array[]::uuid[]);
  v_owner public.profiles%rowtype;
  v_is_full_admin boolean := public.is_admin();
  v_changed_fields text[];
  v_old_category_ids uuid[];
begin
  if not public.has_staff_permission('stores.manage') then
    raise exception 'Store management permission required' using errcode = '42501';
  end if;
  if p_vendor_id is null or jsonb_typeof(p_values) is distinct from 'object' then
    raise exception 'Invalid store data' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_object_keys(p_values) as supplied(key) where supplied.key not in (
      'business_name','owner_name','slug','description','phone','email','additional_phones',
      'commercial_register','tax_number','store_address','latitude','longitude',
      'national_id_front_url','national_id_back_url','logo_url','banner_url','documents',
      'city','region','specialization','social_links','settings','is_open','rejection_reason'
    )
  ) then raise exception 'Unsupported store field' using errcode = '22023'; end if;
  if cardinality(v_category_ids) = 0 then
    raise exception 'At least one active store category is required' using errcode = '23514';
  end if;
  if exists (
    select 1 from unnest(v_category_ids) as requested(category_id)
    group by requested.category_id having count(*) > 1
  ) then raise exception 'Duplicate store category' using errcode = '22023'; end if;

  select * into v_store from public.vendors where id = p_vendor_id for update;
  if not found or (not v_is_full_admin and v_store.status not in ('approved'::public.approval_status, 'pending'::public.approval_status)) then
    raise exception 'Store not found or unavailable' using errcode = '42501';
  end if;
  if not v_is_full_admin and (
    p_owner_id is not null and p_owner_id is distinct from v_store.owner_id
    or exists (
      select 1 from jsonb_object_keys(p_values) as supplied(key) where supplied.key not in (
        'business_name','owner_name','slug','description','phone','email','additional_phones',
        'store_address','latitude','longitude','logo_url','banner_url',
        'city','region','specialization','social_links','is_open'
      )
    )
  ) then raise exception 'This staff account may only edit public store details' using errcode = '42501'; end if;
  if exists (
    select 1 from unnest(v_category_ids) requested(category_id)
    left join public.categories c on c.id = requested.category_id
    where c.id is null or (not c.is_active and not exists(
      select 1 from public.vendor_categories vc
      where vc.vendor_id = p_vendor_id and vc.category_id = requested.category_id
    ))
  ) then raise exception 'All store categories must exist and be active' using errcode = '23514'; end if;
  if p_values ? 'business_name' and (nullif(btrim(p_values->>'business_name'), '') is null or length(p_values->>'business_name') > 120)
    or p_values ? 'owner_name' and (nullif(btrim(p_values->>'owner_name'), '') is null or length(p_values->>'owner_name') > 120)
    or p_values ? 'slug' and (p_values->>'slug' !~ '^[a-z0-9-]{1,90}$')
    or p_values ? 'email' and (p_values->>'email' !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(p_values->>'email') > 160)
    or p_values ? 'phone' and (length(p_values->>'phone') not between 6 and 30 or p_values->>'phone' !~ '^[+0-9() -]+$')
    or p_values ? 'store_address' and (nullif(btrim(p_values->>'store_address'), '') is null or length(p_values->>'store_address') > 240)
    or p_values ? 'commercial_register' and length(p_values->>'commercial_register') > 80
    or p_values ? 'tax_number' and length(p_values->>'tax_number') > 80 then
    raise exception 'Store data is invalid' using errcode = '22023';
  end if;
  if p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then
    if public.current_app_role() <> 'super_admin'::public.user_role then
      raise exception 'Only the application owner can transfer a store' using errcode = '42501';
    end if;
    perform pg_advisory_xact_lock(hashtextextended(p_owner_id::text, 0));
    select * into v_owner from public.profiles
      where id = p_owner_id and role = 'vendor'::public.user_role and is_active for update;
    if not found or exists(
      select 1 from public.vendors where owner_id = p_owner_id and id <> p_vendor_id
    ) then raise exception 'The requested store owner is unavailable' using errcode = '23514'; end if;
  end if;
  if jsonb_typeof(coalesce(p_values->'additional_phones', '[]'::jsonb)) <> 'array'
    or jsonb_typeof(coalesce(p_values->'social_links', '{}'::jsonb)) <> 'object'
    or jsonb_typeof(coalesce(p_values->'settings', '{}'::jsonb)) <> 'object'
    or jsonb_typeof(coalesce(p_values->'documents', '[]'::jsonb)) <> 'array'
    or exists (
      select 1 from jsonb_array_elements_text(coalesce(p_values->'additional_phones', '[]'::jsonb)) as phones(phone)
      where length(phone) not between 6 and 30 or phone !~ '^[+0-9() -]+$'
    ) then
    raise exception 'Store settings are invalid' using errcode = '22023';
  end if;
  select coalesce(array_agg(vc.category_id order by vc.category_id), array[]::uuid[])
    into v_old_category_ids
    from public.vendor_categories vc where vc.vendor_id = p_vendor_id;
  if (p_values ? 'latitude' and nullif(p_values->>'latitude', '') is not null
      and (nullif(p_values->>'latitude', '')::numeric < -90 or nullif(p_values->>'latitude', '')::numeric > 90))
    or (p_values ? 'longitude' and nullif(p_values->>'longitude', '') is not null
      and (nullif(p_values->>'longitude', '')::numeric < -180 or nullif(p_values->>'longitude', '')::numeric > 180)) then
    raise exception 'Invalid store coordinates' using errcode = '22023';
  end if;
  if p_values ? 'logo_url' and coalesce(p_values->>'logo_url', '') <> ''
    and p_values->>'logo_url' !~ '^https?://[^[:space:]]+$' then
    raise exception 'Invalid store logo URL' using errcode = '22023';
  end if;
  if p_values ? 'banner_url' and coalesce(p_values->>'banner_url', '') <> ''
    and p_values->>'banner_url' !~ '^https?://[^[:space:]]+$' then
    raise exception 'Invalid store banner URL' using errcode = '22023';
  end if;

  delete from public.vendor_categories vc
    where vc.vendor_id = p_vendor_id and not (vc.category_id = any(v_category_ids));
  insert into public.vendor_categories(vendor_id, category_id)
    select p_vendor_id, requested.category_id
    from unnest(v_category_ids) as requested(category_id) on conflict do nothing;
  update public.vendors set
    business_name = case when p_values ? 'business_name' then btrim(p_values->>'business_name') else business_name end,
    owner_name = case when p_values ? 'owner_name' then btrim(p_values->>'owner_name') else owner_name end,
    slug = case when p_values ? 'slug' then lower(btrim(p_values->>'slug')) else slug end,
    description = case when p_values ? 'description' then p_values->'description' else description end,
    phone = case when p_values ? 'phone' then btrim(p_values->>'phone') else phone end,
    email = case when p_values ? 'email' then lower(btrim(p_values->>'email')) else email end,
    additional_phones = case when p_values ? 'additional_phones'
      then array(select jsonb_array_elements_text(p_values->'additional_phones')) else additional_phones end,
    commercial_register = case when p_values ? 'commercial_register' then btrim(p_values->>'commercial_register') else commercial_register end,
    tax_number = case when p_values ? 'tax_number' then btrim(p_values->>'tax_number') else tax_number end,
    store_address = case when p_values ? 'store_address' then btrim(p_values->>'store_address') else store_address end,
    latitude = case when p_values ? 'latitude' then nullif(p_values->>'latitude', '')::numeric else latitude end,
    longitude = case when p_values ? 'longitude' then nullif(p_values->>'longitude', '')::numeric else longitude end,
    national_id_front_url = case when p_values ? 'national_id_front_url' then nullif(p_values->>'national_id_front_url', '') else national_id_front_url end,
    national_id_back_url = case when p_values ? 'national_id_back_url' then nullif(p_values->>'national_id_back_url', '') else national_id_back_url end,
    logo_url = case when p_values ? 'logo_url' then nullif(p_values->>'logo_url', '') else logo_url end,
    banner_url = case when p_values ? 'banner_url' then nullif(p_values->>'banner_url', '') else banner_url end,
    documents = case when p_values ? 'documents' then p_values->'documents' else documents end,
    city = case when p_values ? 'city' then nullif(btrim(p_values->>'city'), '') else city end,
    region = case when p_values ? 'region' then nullif(btrim(p_values->>'region'), '') else region end,
    specialization = case when p_values ? 'specialization' then nullif(btrim(p_values->>'specialization'), '') else specialization end,
    social_links = case when p_values ? 'social_links' then p_values->'social_links' else social_links end,
    settings = case when p_values ? 'settings' then p_values->'settings' else settings end,
    rejection_reason = case when p_values ? 'rejection_reason' then nullif(btrim(p_values->>'rejection_reason'), '') else rejection_reason end,
    category_id = v_category_ids[1],
    is_open = case when p_values ? 'is_open' then (p_values->>'is_open')::boolean else is_open end,
    owner_id = coalesce(p_owner_id, owner_id),
    updated_at = now()
    where id = p_vendor_id returning * into v_updated;
  if p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then
    update public.store_owner_email_change_requests
      set status = 'superseded'
      where vendor_id = p_vendor_id and status in ('pending_confirmation','confirmation_sent');
  end if;

  select coalesce(array_agg(field order by field), array[]::text[]) into v_changed_fields
    from (
      select old_fields.key as field
      from jsonb_each(to_jsonb(v_store)) old_fields
      join jsonb_each(to_jsonb(v_updated)) new_fields on new_fields.key = old_fields.key
      where old_fields.value is distinct from new_fields.value
        and old_fields.key not in ('updated_at','rating')
    ) changed;
  if v_old_category_ids is distinct from (
    select coalesce(array_agg(requested.category_id order by requested.category_id), array[]::uuid[])
    from unnest(v_category_ids) as requested(category_id)
  ) then
    v_changed_fields := array_append(v_changed_fields, 'categories');
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(auth.uid(),
      case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id
        then 'store_updated_owner_transferred' else 'store_updated' end,
      'vendor', p_vendor_id,
      jsonb_build_object(
        'changed_fields', v_changed_fields,
        'previous_owner_id', case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then v_store.owner_id else null end,
        'owner_id', case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then p_owner_id else null end
      ));
  return true;
end;
$$;
revoke all on function public.update_admin_store_details(uuid, jsonb, uuid[], uuid) from public, anon;
grant execute on function public.update_admin_store_details(uuid, jsonb, uuid[], uuid) to authenticated;

create table if not exists public.store_owner_email_change_requests (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  owner_id uuid not null references public.profiles(id),
  requested_by uuid not null references public.profiles(id),
  new_email text not null,
  status text not null default 'pending_confirmation'
    check (status in ('pending_confirmation','confirmation_sent','completed','superseded')),
  requested_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  completed_at timestamptz
);
create unique index if not exists store_owner_email_change_one_pending
  on public.store_owner_email_change_requests(vendor_id)
  where status in ('pending_confirmation','confirmation_sent');
alter table public.store_owner_email_change_requests enable row level security;
revoke all on public.store_owner_email_change_requests from public, anon, authenticated;

create or replace function public.request_admin_store_owner_email_change(p_vendor_id uuid, p_new_email text)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_owner_id uuid;
  v_owner_email text;
  v_email text := lower(btrim(coalesce(p_new_email, '')));
  v_request_id uuid;
begin
  if public.current_app_role() <> 'super_admin'::public.user_role then
    raise exception 'Only the application owner can request a login email change' using errcode = '42501';
  end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
    raise exception 'Invalid email address' using errcode = '22023';
  end if;
  select owner_id into v_owner_id from public.vendors where id = p_vendor_id for update;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;
  select email into v_owner_email from public.profiles where id = v_owner_id and is_active;
  if not found then raise exception 'Store owner is unavailable' using errcode = '23514'; end if;
  if lower(v_owner_email) = v_email then
    raise exception 'The new email is already in use by this account' using errcode = '22023';
  end if;
  if exists(select 1 from public.profiles p where lower(p.email) = v_email and p.id <> v_owner_id) then
    raise exception 'Email address is already associated with another account' using errcode = '23505';
  end if;
  if exists(select 1 from auth.users u where lower(u.email) = v_email and u.id <> v_owner_id) then
    raise exception 'Email address is already in use' using errcode = '23505';
  end if;
  update public.store_owner_email_change_requests
    set status = 'superseded'
    where vendor_id = p_vendor_id and status in ('pending_confirmation','confirmation_sent');
  insert into public.store_owner_email_change_requests(vendor_id, owner_id, requested_by, new_email)
    values(p_vendor_id, v_owner_id, auth.uid(), v_email)
    returning id into v_request_id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(auth.uid(), 'store_owner_login_email_change_requested', 'vendor', p_vendor_id,
      jsonb_build_object('request_id', v_request_id, 'owner_id', v_owner_id));
  insert into public.notifications(user_id, title, body, data, category, vendor_id, dedupe_key)
    values(v_owner_id, '{"ar":"تحديث مطلوب لبريد دخول متجرك","en":"Store login email update requested"}',
      '{"ar":"راجع ملفك الشخصي لإرسال رسالة تأكيد إلى البريد الجديد. لن يتغير بريد الدخول قبل تأكيده.","en":"Review your profile to request a confirmation email. Your login email will not change until you confirm it."}',
      jsonb_build_object('href', '/account/profile', 'vendor_id', p_vendor_id, 'request_id', v_request_id),
      'important', p_vendor_id, 'store-login-email-change:' || v_request_id::text);
  return v_request_id;
end;
$$;
revoke all on function public.request_admin_store_owner_email_change(uuid, text) from public, anon;
grant execute on function public.request_admin_store_owner_email_change(uuid, text) to authenticated;

create or replace function public.get_my_pending_store_email_changes()
returns table(request_id uuid, vendor_id uuid, store_name text, new_email text, expires_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, r.vendor_id, v.business_name, r.new_email, r.expires_at
  from public.store_owner_email_change_requests r
  join public.vendors v on v.id = r.vendor_id and v.owner_id = auth.uid()
  where r.owner_id = auth.uid()
    and r.status in ('pending_confirmation','confirmation_sent')
    and r.expires_at > now()
  order by r.requested_at desc;
$$;
revoke all on function public.get_my_pending_store_email_changes() from public, anon;
grant execute on function public.get_my_pending_store_email_changes() to authenticated;

create or replace function public.get_my_store_email_change(p_request_id uuid)
returns table(new_email text)
language sql stable security definer set search_path = '' as $$
  select r.new_email
  from public.store_owner_email_change_requests r
  join public.vendors v on v.id = r.vendor_id and v.owner_id = auth.uid()
  where r.id = p_request_id and r.owner_id = auth.uid()
    and r.status in ('pending_confirmation','confirmation_sent')
    and r.expires_at > now();
$$;
revoke all on function public.get_my_store_email_change(uuid) from public, anon;
grant execute on function public.get_my_store_email_change(uuid) to authenticated;

create or replace function public.mark_my_store_email_change_sent(p_request_id uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.store_owner_email_change_requests r
    set status = 'confirmation_sent'
    from public.vendors v
    where r.id = p_request_id and r.owner_id = auth.uid()
      and r.status in ('pending_confirmation','confirmation_sent')
      and r.expires_at > now() and v.id = r.vendor_id and v.owner_id = auth.uid();
  return found;
end;
$$;
revoke all on function public.mark_my_store_email_change_sent(uuid) from public, anon;
grant execute on function public.mark_my_store_email_change_sent(uuid) to authenticated;

create or replace function public.complete_store_owner_email_change()
returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not distinct from old.email then return new; end if;
  with completed as (
    update public.store_owner_email_change_requests r
      set status = 'completed', completed_at = now()
      from public.vendors v
      where r.owner_id = new.id and r.new_email = lower(new.email)
        and r.status in ('pending_confirmation','confirmation_sent')
        and r.expires_at > now() and v.id = r.vendor_id and v.owner_id = new.id
      returning r.vendor_id
  )
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    select new.id, 'store_owner_login_email_changed', 'vendor', completed.vendor_id,
      jsonb_build_object('email_change_confirmed', true) from completed;
  return new;
end;
$$;
revoke all on function public.complete_store_owner_email_change() from public, anon, authenticated;
drop trigger if exists complete_store_owner_email_change on public.profiles;
create trigger complete_store_owner_email_change
  after update of email on public.profiles
  for each row execute function public.complete_store_owner_email_change();

create or replace function public.update_admin_store_media(
  p_vendor_id uuid, p_logo_url text, p_banner_url text
)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_staff_permission('stores.manage') then
    raise exception 'Store management permission required' using errcode = '42501';
  end if;
  if p_logo_url is not null and p_logo_url !~ '^https?://[^[:space:]]+$'
    or p_banner_url is not null and p_banner_url !~ '^https?://[^[:space:]]+$' then
    raise exception 'Invalid store media URL' using errcode = '22023';
  end if;
  update public.vendors set logo_url = p_logo_url, banner_url = p_banner_url, updated_at = now()
    where id = p_vendor_id;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(auth.uid(), 'store_media_updated', 'vendor', p_vendor_id,
      jsonb_build_object('fields', array['logo_url','banner_url']));
  return true;
end;
$$;
revoke all on function public.update_admin_store_media(uuid, text, text) from public, anon;
grant execute on function public.update_admin_store_media(uuid, text, text) to authenticated;

create or replace function public.can_upload_admin_store_media(p_vendor_id uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.has_staff_permission('stores.manage')
    and exists(select 1 from public.vendors v where v.id = p_vendor_id);
$$;
revoke all on function public.can_upload_admin_store_media(uuid) from public, anon;
grant execute on function public.can_upload_admin_store_media(uuid) to authenticated;

create or replace function public.set_admin_store_approval(
  p_vendor_id uuid, p_status text, p_rejection_reason text default null
)
returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.current_app_role() <> 'super_admin'::public.user_role then
    raise exception 'Only the application owner can change store approval' using errcode = '42501';
  end if;
  if coalesce(p_status, '') not in ('approved','rejected','pending') then
    raise exception 'Invalid store status' using errcode = '22023';
  end if;
  update public.vendors set
    status = p_status::public.approval_status,
    approved_by = case when p_status = 'approved' then auth.uid() else null end,
    approved_at = case when p_status = 'approved' then now() else null end,
    rejection_reason = case when p_status = 'rejected' then nullif(left(btrim(p_rejection_reason), 500), '') else null end,
    is_open = p_status = 'approved',
    updated_at = now()
    where id = p_vendor_id;
  if not found then raise exception 'Store not found' using errcode = 'P0002'; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(auth.uid(), 'store_approval_updated', 'vendor', p_vendor_id,
      jsonb_build_object('status', p_status, 'rejection_reason',
        case when p_status = 'rejected' then nullif(left(btrim(p_rejection_reason), 500), '') else null end));
  return true;
end;
$$;
revoke all on function public.set_admin_store_approval(uuid, text, text) from public, anon;
grant execute on function public.set_admin_store_approval(uuid, text, text) to authenticated;

drop policy if exists merchant_documents_upload on storage.objects;
create policy merchant_documents_upload on storage.objects for insert to authenticated
with check (
  bucket_id = 'vendor-documents'
  and (
    public.is_admin()
    or (
      public.has_staff_permission('stores.manage')
      and exists (
        select 1 from public.profiles p
        where p.id = nullif((storage.foldername(name))[1], '')::uuid
          and (storage.foldername(name))[2] = 'stores'
          and p.role = 'vendor'::public.user_role and p.is_active
      )
    )
    or (
      (storage.foldername(name))[1] = auth.uid()::text
      and public.is_active_account()
    )
  )
);

drop policy if exists storage_store_media_upload on storage.objects;
create policy storage_store_media_upload on storage.objects for insert to authenticated
with check (
  bucket_id in ('store-media','product-media') and (
    public.is_admin()
    or (bucket_id = 'product-media' and public.has_staff_permission('catalog.manage') and (storage.foldername(name))[1] = 'admin')
    or (bucket_id = 'store-media' and public.has_staff_permission('catalog.manage') and (storage.foldername(name))[1] = 'admin' and (storage.foldername(name))[2] = 'categories')
    or (bucket_id = 'store-media' and public.has_staff_permission('marketing.manage') and (storage.foldername(name))[1] = 'admin' and (storage.foldername(name))[2] = 'banners')
    or (
      bucket_id = 'store-media'
      and public.has_staff_permission('stores.manage')
      and (storage.foldername(name))[1] = 'admin'
      and (storage.foldername(name))[2] = 'stores'
      and public.can_upload_admin_store_media(nullif((storage.foldername(name))[3], '')::uuid)
    )
    or case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.owns_vendor(((storage.foldername(name))[1])::uuid) else false end
  )
);
