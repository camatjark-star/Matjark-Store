create or replace function public.prevent_removing_used_vendor_category()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if exists (
    select 1 from public.products p
    where p.vendor_id = old.vendor_id and p.category_id = old.category_id and p.admin_deleted_at is null
  ) then
    raise exception 'Move or reassign this store category products first' using errcode = '23503';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
revoke all on function public.prevent_removing_used_vendor_category() from public, anon, authenticated;

create or replace function public.update_admin_store_details(
  p_vendor_id uuid, p_values jsonb, p_category_ids uuid[], p_owner_id uuid default null
)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_store public.vendors%rowtype;
  v_updated public.vendors%rowtype;
  v_category_ids uuid[] := coalesce(p_category_ids, array[]::uuid[]);
  v_old_category_ids uuid[];
  v_added_category_ids uuid[];
  v_removed_category_ids uuid[];
  v_replacement_category_id uuid;
  v_reassigned_products_count integer := 0;
  v_owner public.profiles%rowtype;
  v_is_full_admin boolean := public.is_admin();
  v_changed_fields text[];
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

  select coalesce(array_agg(requested.category_id order by requested.category_id), array[]::uuid[])
    into v_added_category_ids
    from unnest(v_category_ids) requested(category_id)
    where not (requested.category_id = any(v_old_category_ids));
  select coalesce(array_agg(existing.category_id order by existing.category_id), array[]::uuid[])
    into v_removed_category_ids
    from unnest(v_old_category_ids) existing(category_id)
    where not (existing.category_id = any(v_category_ids));

  if cardinality(v_removed_category_ids) > 0 and exists (
    select 1 from public.products p
    where p.vendor_id = p_vendor_id and p.category_id = any(v_removed_category_ids)
  ) then
    if cardinality(v_added_category_ids) = 1 then
      v_replacement_category_id := v_added_category_ids[1];
    elsif cardinality(v_category_ids) = 1 then
      v_replacement_category_id := v_category_ids[1];
    else
      raise exception 'Select one destination category for products in the removed category'
        using errcode = '23514';
    end if;
  end if;

  insert into public.vendor_categories(vendor_id, category_id)
    select p_vendor_id, requested.category_id
    from unnest(v_category_ids) as requested(category_id) on conflict do nothing;
  if v_replacement_category_id is not null then
    update public.products p
      set category_id = v_replacement_category_id
      where p.vendor_id = p_vendor_id and p.category_id = any(v_removed_category_ids)
        and p.admin_deleted_at is null;
    get diagnostics v_reassigned_products_count = row_count;
  end if;
  delete from public.vendor_categories vc
    where vc.vendor_id = p_vendor_id and not (vc.category_id = any(v_category_ids));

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
        'product_categories_reassigned', v_reassigned_products_count,
        'previous_owner_id', case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then v_store.owner_id else null end,
        'owner_id', case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then p_owner_id else null end
      ));
  return true;
end;
$$;
revoke all on function public.update_admin_store_details(uuid, jsonb, uuid[], uuid) from public, anon;
grant execute on function public.update_admin_store_details(uuid, jsonb, uuid[], uuid) to authenticated;
