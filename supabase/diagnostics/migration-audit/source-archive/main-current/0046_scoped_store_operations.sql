-- Scoped store operators may maintain approved store details and availability.
alter table public.staff_permission_grants
  drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants
  add constraint staff_permission_grants_permission_key_check
  check (permission_key in (
    'catalog.manage','orders.manage','customers.manage','inventory.manage',
    'marketing.manage','shipping.manage','reports.view','payments.manage','stores.manage'
  ));

create or replace function public.set_staff_permissions(
  p_profile_id uuid, p_full_access boolean, p_permission_keys text[] default array[]::text[]
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_keys text[]:=coalesce(p_permission_keys,array[]::text[]);
begin
  if public.current_app_role()<>'super_admin'::public.user_role then raise exception 'Only the application owner can manage staff permissions' using errcode='42501'; end if;
  if p_profile_id is null or p_profile_id=auth.uid() then raise exception 'Invalid staff account' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) requested(permission_key) where requested.permission_key not in (
    'catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage','reports.view','payments.manage','stores.manage'
  )) then raise exception 'Unsupported staff permission' using errcode='22023'; end if;
  if p_full_access and cardinality(v_keys)>0 then raise exception 'Full access cannot include scoped permission values' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) requested(permission_key) group by requested.permission_key having count(*)>1) then raise exception 'Duplicate staff permissions are not allowed' using errcode='22023'; end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.role='admin'::public.user_role for update;
  if not found then raise exception 'Staff account not found' using errcode='P0002'; end if;
  delete from public.staff_permission_grants where profile_id=p_profile_id;
  update public.profiles set staff_permissions_enforced=not p_full_access,updated_at=now() where id=p_profile_id;
  if not p_full_access and cardinality(v_keys)>0 then
    insert into public.staff_permission_grants(profile_id,permission_key,granted_by)
    select p_profile_id,requested.permission_key,auth.uid() from unnest(v_keys) requested(permission_key);
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'staff_permissions_updated','profile',p_profile_id,jsonb_build_object('full_access',p_full_access,'permissions',case when p_full_access then array[]::text[] else v_keys end));
  return true;
end;
$$;

-- RLS grants store access to approved store rows only. Protected approval/ownership columns remain guarded by existing trigger.
drop policy if exists vendors_staff_operational_read on public.vendors;
create policy vendors_staff_operational_read on public.vendors for select to authenticated
  using (public.has_staff_permission('stores.manage') and status='approved'::public.approval_status);
drop policy if exists vendors_staff_operational_update on public.vendors;
create policy vendors_staff_operational_update on public.vendors for update to authenticated
  using (public.has_staff_permission('stores.manage') and status='approved'::public.approval_status)
  with check (public.has_staff_permission('stores.manage') and status='approved'::public.approval_status);

create or replace function public.enforce_scoped_store_fields()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if public.current_app_role()='admin'::public.user_role
    and coalesce((select p.staff_permissions_enforced from public.profiles p where p.id=auth.uid()),false)
    and public.has_staff_permission('stores.manage') and not public.is_admin() then
    if old.status<>'approved'::public.approval_status then
      raise exception 'Scoped store staff may only edit approved stores' using errcode='42501';
    end if;
    if (to_jsonb(new)-array['business_name','slug','description','phone','email','store_address','logo_url','banner_url','category_id','is_open','updated_at'])
      is distinct from (to_jsonb(old)-array['business_name','slug','description','phone','email','store_address','logo_url','banner_url','category_id','is_open','updated_at']) then
      raise exception 'Scoped store staff may only edit public store details and availability' using errcode='42501';
    end if;
    if new.category_id is distinct from old.category_id and (new.category_id is null or not exists(
      select 1 from public.vendor_categories vc where vc.vendor_id=new.id and vc.category_id=new.category_id
    )) then raise exception 'Primary store category must be assigned to the store' using errcode='23514'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_scoped_store_fields() from public,anon,authenticated;
drop trigger if exists enforce_scoped_store_fields on public.vendors;
create trigger enforce_scoped_store_fields before update on public.vendors for each row execute function public.enforce_scoped_store_fields();

-- Store-category assignment is within stores.manage; used categories remain protected by the existing trigger.
drop policy if exists vendor_categories_admin_write on public.vendor_categories;
create policy vendor_categories_admin_write on public.vendor_categories for all to authenticated
  using (public.is_admin() or (public.has_staff_permission('stores.manage') and exists(select 1 from public.vendors v where v.id=vendor_categories.vendor_id and v.status='approved'::public.approval_status)))
  with check (public.is_admin() or (public.has_staff_permission('stores.manage') and exists(select 1 from public.vendors v where v.id=vendor_categories.vendor_id and v.status='approved'::public.approval_status)));

drop function if exists public.set_vendor_categories(uuid,uuid[]);
create function public.set_vendor_categories(p_vendor_id uuid,p_category_ids uuid[])
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
declare v_category_ids uuid[]:=coalesce(p_category_ids,'{}'::uuid[]);
begin
  if not public.has_staff_permission('stores.manage') then raise exception 'Store management permission required' using errcode='42501'; end if;
  if cardinality(v_category_ids)=0 then raise exception 'At least one active store category is required' using errcode='23514'; end if;
  if not exists(select 1 from public.vendors where id=p_vendor_id and (status='approved' or public.is_admin())) then raise exception 'Approved store not found'; end if;
  if exists(select 1 from unnest(v_category_ids) requested(category_id)
    left join public.categories c on c.id=requested.category_id where c.id is null or not c.is_active) then
    raise exception 'All store categories must exist and be active' using errcode='23514';
  end if;
  delete from public.vendor_categories vc where vc.vendor_id=p_vendor_id and not (vc.category_id=any(v_category_ids));
  insert into public.vendor_categories(vendor_id,category_id)
    select p_vendor_id,requested.category_id from unnest(v_category_ids) requested(category_id) on conflict do nothing;
  update public.vendors set category_id=v_category_ids[1] where id=p_vendor_id;
end;
$$;
revoke all on function public.set_vendor_categories(uuid,uuid[]) from public,anon;
grant execute on function public.set_vendor_categories(uuid,uuid[]) to authenticated;

-- Save operational store fields, category links, and an optional owner transfer atomically.
create or replace function public.update_admin_store(
  p_vendor_id uuid, p_business_name text, p_slug text, p_description jsonb,
  p_phone text, p_email text, p_store_address text, p_logo_url text, p_banner_url text,
  p_is_open boolean, p_category_ids uuid[], p_owner_id uuid default null
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_store public.vendors%rowtype;
  v_category_ids uuid[]:=coalesce(p_category_ids,'{}'::uuid[]);
begin
  if not public.has_staff_permission('stores.manage') then raise exception 'Store management permission required' using errcode='42501'; end if;
  if cardinality(v_category_ids)=0 then raise exception 'At least one active store category is required' using errcode='23514'; end if;
  select * into v_store from public.vendors where id=p_vendor_id for update;
  if not found or (not public.is_admin() and v_store.status<>'approved'::public.approval_status) then raise exception 'Approved store not found' using errcode='42501'; end if;
  if exists(select 1 from unnest(v_category_ids) requested(category_id) left join public.categories c on c.id=requested.category_id where c.id is null or not c.is_active) then
    raise exception 'All store categories must exist and be active' using errcode='23514';
  end if;
  if p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then
    if public.current_app_role()<>'super_admin'::public.user_role then raise exception 'Only the application owner can transfer a store' using errcode='42501'; end if;
    if not exists(select 1 from public.profiles p where p.id=p_owner_id and p.role='vendor'::public.user_role and p.is_active)
      or exists(select 1 from public.vendors v where v.owner_id=p_owner_id and v.id<>p_vendor_id) then
      raise exception 'The requested store owner is unavailable' using errcode='23514';
    end if;
  end if;
  delete from public.vendor_categories vc where vc.vendor_id=p_vendor_id and not (vc.category_id=any(v_category_ids));
  insert into public.vendor_categories(vendor_id,category_id) select p_vendor_id,x from unnest(v_category_ids) x on conflict do nothing;
  update public.vendors set business_name=p_business_name, slug=p_slug, description=p_description,
    phone=p_phone, email=p_email, store_address=p_store_address, logo_url=p_logo_url, banner_url=p_banner_url,
    category_id=v_category_ids[1], is_open=p_is_open,
    owner_id=coalesce(p_owner_id,owner_id), updated_at=now()
    where id=p_vendor_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then 'store_updated_owner_transferred' else 'store_updated' end,
      'vendor',p_vendor_id,jsonb_build_object('category_ids',v_category_ids,'is_open',p_is_open,
        'previous_owner_id',case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then v_store.owner_id else null end,
        'owner_id',case when p_owner_id is not null and p_owner_id is distinct from v_store.owner_id then p_owner_id else null end));
  return true;
end;
$$;
revoke all on function public.update_admin_store(uuid,text,text,jsonb,text,text,text,text,text,boolean,uuid[],uuid) from public,anon;
grant execute on function public.update_admin_store(uuid,text,text,jsonb,text,text,text,text,text,boolean,uuid[],uuid) to authenticated;

create or replace function public.get_admin_vendor_summary()
returns table(vendor_id uuid,product_count bigint,order_count bigint,delivered_sales numeric)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('stores.manage') then raise exception 'Store management permission required' using errcode='42501'; end if;
  return query select v.id,
    (select count(*) from public.products p where p.vendor_id=v.id),
    (select count(*) from public.orders o where o.vendor_id=v.id),
    coalesce((select sum(o.total_amount) from public.orders o where o.vendor_id=v.id and o.status='delivered'),0)::numeric
  from public.vendors v
  where public.is_admin() or v.status='approved'::public.approval_status
  order by v.created_at desc;
end;
$$;
revoke all on function public.get_admin_vendor_summary() from public,anon;
grant execute on function public.get_admin_vendor_summary() to authenticated;

-- Store managers upload only into the media folder for an approved store they can manage.
drop policy if exists storage_store_media_upload on storage.objects;
create policy storage_store_media_upload on storage.objects for insert to authenticated
with check (
  bucket_id in ('store-media','product-media') and (
    public.is_admin()
    or (bucket_id='product-media' and public.has_staff_permission('catalog.manage') and (storage.foldername(name))[1]='admin')
    or (bucket_id='store-media' and public.has_staff_permission('catalog.manage') and (storage.foldername(name))[1]='admin' and (storage.foldername(name))[2]='categories')
    or (bucket_id='store-media' and public.has_staff_permission('marketing.manage') and (storage.foldername(name))[1]='admin' and (storage.foldername(name))[2]='banners')
    or (bucket_id='store-media' and public.has_staff_permission('stores.manage') and (storage.foldername(name))[1]='admin' and (storage.foldername(name))[2]='stores'
      and exists(select 1 from public.vendors v where v.id=nullif((storage.foldername(name))[3],'')::uuid and v.status='approved'::public.approval_status))
    or case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.owns_vendor(((storage.foldername(name))[1])::uuid) else false end
  )
);
