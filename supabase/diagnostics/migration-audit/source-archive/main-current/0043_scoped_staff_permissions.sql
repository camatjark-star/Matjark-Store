-- Add scoped staff grants without changing existing administrator access by default.
alter table public.profiles
  add column if not exists staff_permissions_enforced boolean not null default false;

create table if not exists public.staff_permission_grants (
  profile_id uuid not null references public.profiles(id) on delete cascade,
  permission_key text not null check (permission_key in ('catalog.manage','orders.manage','customers.manage')),
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (profile_id, permission_key)
);

alter table public.staff_permission_grants enable row level security;
revoke all on public.staff_permission_grants from anon, authenticated;
grant select on public.staff_permission_grants to authenticated;
drop policy if exists staff_permission_grants_owner_read on public.staff_permission_grants;
create policy staff_permission_grants_owner_read on public.staff_permission_grants
  for select to authenticated using (public.current_app_role() = 'super_admin'::public.user_role);

create or replace function public.has_staff_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_app_role() = 'super_admin'::public.user_role then true
    when public.current_app_role() <> 'admin'::public.user_role then false
    when p_permission not in (
      'catalog.manage','orders.manage','customers.manage','stores.manage',
      'dashboard.view','reports.view','payments.manage','marketing.manage',
      'inventory.manage','shipping.manage','notifications.manage','activity.read','system.manage'
    ) then false
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false) then true
    else exists (
      select 1 from public.staff_permission_grants g
      where g.profile_id = auth.uid() and g.permission_key = p_permission
    )
  end;
$$;

create or replace function public.get_my_staff_permissions()
returns text[]
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when public.current_app_role() = 'super_admin'::public.user_role then array['*']::text[]
    when public.current_app_role() <> 'admin'::public.user_role then array[]::text[]
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false) then array['*']::text[]
    else coalesce(
      (select array_agg(g.permission_key order by g.permission_key)
       from public.staff_permission_grants g where g.profile_id = auth.uid()),
      array[]::text[]
    )
  end;
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.current_app_role() = 'super_admin'::public.user_role
    or (
      public.current_app_role() = 'admin'::public.user_role
      and not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false)
    );
$$;

create or replace function public.protect_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_role public.user_role := public.current_app_role();
begin
  if new.id is distinct from old.id then
    raise exception 'Profile identity cannot be changed' using errcode = '42501';
  end if;
  if new.role is distinct from old.role and auth.uid() is not null then
    if actor_role <> 'super_admin' or new.id = auth.uid() or old.role = 'super_admin' then
      raise exception 'Only the application owner may change another non-owner role' using errcode = '42501';
    end if;
  end if;
  if new.staff_permissions_enforced is distinct from old.staff_permissions_enforced
     and auth.uid() is not null and actor_role <> 'super_admin' then
    raise exception 'Only the application owner may change staff permission mode' using errcode = '42501';
  end if;
  if new.is_active is distinct from old.is_active and auth.uid() is not null then
    if new.id = auth.uid()
      or actor_role not in ('admin', 'super_admin')
      or (actor_role = 'admin' and old.role <> 'customer')
      or coalesce(current_setting('matjark.customer_status_rpc', true), '') <> 'on' then
      raise exception 'Account status changes must use the authorized account workflow' using errcode = '42501';
    end if;
  end if;
  if actor_role = 'admin'
     and coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false)
     and old.role = 'customer'
     and (to_jsonb(new) - array['full_name','phone','updated_at','is_active'])
         is distinct from (to_jsonb(old) - array['full_name','phone','updated_at','is_active']) then
    raise exception 'Scoped customer managers may only edit name and phone' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.protect_profile_role() from public, anon, authenticated;

create or replace function public.set_staff_permissions(
  p_profile_id uuid,
  p_full_access boolean,
  p_permission_keys text[] default array[]::text[]
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_keys text[] := coalesce(p_permission_keys, array[]::text[]);
begin
  if public.current_app_role() <> 'super_admin'::public.user_role then
    raise exception 'Only the application owner can manage staff permissions' using errcode = '42501';
  end if;
  if p_profile_id is null or p_profile_id = auth.uid() then
    raise exception 'Invalid staff account' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_keys) as requested(permission_key)
    where requested.permission_key not in ('catalog.manage','orders.manage','customers.manage')
  ) then
    raise exception 'Unsupported staff permission' using errcode = '22023';
  end if;
  if p_full_access and cardinality(v_keys) > 0 then
    raise exception 'Full access cannot include scoped permission values' using errcode = '22023';
  end if;
  if exists (
    select 1 from unnest(v_keys) as requested(permission_key)
    group by requested.permission_key having count(*) > 1
  ) then
    raise exception 'Duplicate staff permissions are not allowed' using errcode = '22023';
  end if;
  perform 1 from public.profiles p where p.id = p_profile_id and p.role = 'admin'::public.user_role for update;
  if not found then raise exception 'Staff account not found' using errcode = 'P0002'; end if;

  delete from public.staff_permission_grants where profile_id = p_profile_id;
  update public.profiles
    set staff_permissions_enforced = not p_full_access, updated_at = now()
    where id = p_profile_id;
  if not p_full_access and cardinality(v_keys) > 0 then
    insert into public.staff_permission_grants(profile_id, permission_key, granted_by)
      select p_profile_id, requested.permission_key, auth.uid()
      from unnest(v_keys) as requested(permission_key);
  end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(auth.uid(), 'staff_permissions_updated', 'profile', p_profile_id,
      jsonb_build_object('full_access', p_full_access, 'permissions', case when p_full_access then array[]::text[] else v_keys end));
  return true;
end;
$$;

-- Existing admin accounts retain their current full access until the owner applies a scoped set.
revoke all on function public.has_staff_permission(text) from public, anon;
revoke all on function public.get_my_staff_permissions() from public, anon;
revoke all on function public.set_staff_permissions(uuid,boolean,text[]) from public, anon;
grant execute on function public.has_staff_permission(text) to authenticated;
grant execute on function public.get_my_staff_permissions() to authenticated;
grant execute on function public.set_staff_permissions(uuid,boolean,text[]) to authenticated;

-- Scoped catalog access.
drop policy if exists categories_staff_catalog_manage on public.categories;
create policy categories_staff_catalog_manage on public.categories for all to authenticated
  using (public.has_staff_permission('catalog.manage'))
  with check (public.has_staff_permission('catalog.manage'));
drop policy if exists products_staff_catalog_read on public.products;
create policy products_staff_catalog_read on public.products for select to authenticated
  using (public.has_staff_permission('catalog.manage'));
drop policy if exists products_staff_catalog_manage on public.products;
create policy products_staff_catalog_manage on public.products for all to authenticated
  using (public.has_staff_permission('catalog.manage'))
  with check (public.has_staff_permission('catalog.manage'));
drop policy if exists vendors_staff_catalog_read on public.vendors;
create policy vendors_staff_catalog_read on public.vendors for select to authenticated
  using (public.has_staff_permission('catalog.manage') and status = 'approved'::public.approval_status);
drop policy if exists vendor_categories_staff_catalog_read on public.vendor_categories;
create policy vendor_categories_staff_catalog_read on public.vendor_categories for select to authenticated
  using (
    public.has_staff_permission('catalog.manage')
    and exists (
      select 1 from public.vendors v join public.categories c on c.id = vendor_categories.category_id
      where v.id = vendor_categories.vendor_id and v.status = 'approved'::public.approval_status and c.is_active
    )
  );

drop policy if exists storage_store_media_upload on storage.objects;
create policy storage_store_media_upload on storage.objects for insert to authenticated
with check (
  bucket_id in ('store-media','product-media')
  and (
    public.is_admin()
    or (bucket_id = 'product-media' and public.has_staff_permission('catalog.manage') and (storage.foldername(name))[1] = 'admin')
    or case
      when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.owns_vendor(((storage.foldername(name))[1])::uuid)
      else false
    end
  )
);

create or replace function public.guard_product_featured_flag()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.is_featured and not public.has_staff_permission('catalog.manage') then
      raise exception 'Catalog permission required to feature a product' using errcode = '42501';
    end if;
  elsif new.is_featured is distinct from old.is_featured and not public.has_staff_permission('catalog.manage') then
    raise exception 'Catalog permission required to change featured status' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_product_featured_flag() from public, anon, authenticated;

-- Scoped order access; payment verification remains reserved to full administrators.
drop policy if exists orders_staff_manage_read on public.orders;
create policy orders_staff_manage_read on public.orders for select to authenticated
  using (public.has_staff_permission('orders.manage'));
drop policy if exists orders_staff_manage_update on public.orders;
create policy orders_staff_manage_update on public.orders for update to authenticated
  using (public.has_staff_permission('orders.manage'))
  with check (public.has_staff_permission('orders.manage'));
drop policy if exists parent_orders_staff_manage_read on public.parent_orders;
create policy parent_orders_staff_manage_read on public.parent_orders for select to authenticated
  using (public.has_staff_permission('orders.manage'));
drop policy if exists order_items_staff_manage_read on public.order_items;
create policy order_items_staff_manage_read on public.order_items for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_items.order_id and public.has_staff_permission('orders.manage')));

create or replace function public.enforce_order_workflow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_is_admin boolean := public.is_admin();
  can_manage_orders boolean := public.has_staff_permission('orders.manage');
  owns_order boolean := public.owns_vendor(old.vendor_id);
begin
  if new.payment_status is distinct from old.payment_status and not actor_is_admin then
    raise exception 'Payment status is managed by full administrators' using errcode = '42501';
  end if;
  if public.has_staff_permission('orders.manage') and not actor_is_admin
     and (to_jsonb(new) - array['status','accepted_at','delivered_at','updated_at'])
         is distinct from (to_jsonb(old) - array['status','accepted_at','delivered_at','updated_at']) then
    raise exception 'Scoped order managers may only change order status' using errcode = '42501';
  end if;
  if new.status is distinct from old.status then
    if not can_manage_orders and not owns_order then
      raise exception 'Order management permission required' using errcode = '42501';
    end if;
    if not (
      (old.status = 'pending' and new.status in ('accepted','cancelled')) or
      (old.status = 'accepted' and new.status in ('preparing','cancelled')) or
      (old.status = 'preparing' and new.status in ('ready','cancelled')) or
      (old.status = 'ready' and new.status in ('out_for_delivery','cancelled')) or
      (old.status = 'out_for_delivery' and new.status = 'delivered') or
      (old.status = 'delivered' and new.status = 'refunded' and actor_is_admin)
    ) then
      raise exception 'Invalid order status transition: % -> %', old.status, new.status using errcode = '23514';
    end if;
    if new.status = 'accepted' and new.accepted_at is null then new.accepted_at := now(); end if;
    if new.status = 'delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_order_workflow() from public, anon, authenticated;

-- Scoped customer access without granting visibility into employee profiles.
drop policy if exists profiles_staff_customer_read on public.profiles;
create policy profiles_staff_customer_read on public.profiles for select to authenticated
  using (role = 'customer'::public.user_role and public.has_staff_permission('customers.manage'));
drop policy if exists profiles_staff_customer_update on public.profiles;
create policy profiles_staff_customer_update on public.profiles for update to authenticated
  using (role = 'customer'::public.user_role and public.has_staff_permission('customers.manage'))
  with check (role = 'customer'::public.user_role and public.has_staff_permission('customers.manage'));
drop policy if exists addresses_staff_customer_read on public.addresses;
create policy addresses_staff_customer_read on public.addresses for select to authenticated
  using (
    public.has_staff_permission('customers.manage')
    and exists (select 1 from public.profiles p where p.id = addresses.user_id and p.role = 'customer'::public.user_role)
  );
drop policy if exists parent_orders_staff_customer_read on public.parent_orders;
create policy parent_orders_staff_customer_read on public.parent_orders for select to authenticated
  using (
    public.has_staff_permission('customers.manage')
    and exists (select 1 from public.profiles p where p.id = parent_orders.customer_id and p.role = 'customer'::public.user_role)
  );
drop policy if exists orders_staff_customer_read on public.orders;
create policy orders_staff_customer_read on public.orders for select to authenticated
  using (
    public.has_staff_permission('customers.manage')
    and exists (select 1 from public.profiles p where p.id = orders.customer_id and p.role = 'customer'::public.user_role)
  );
drop policy if exists order_items_staff_customer_read on public.order_items;
create policy order_items_staff_customer_read on public.order_items for select to authenticated
  using (
    public.has_staff_permission('customers.manage')
    and exists (
      select 1 from public.orders o join public.profiles p on p.id = o.customer_id
      where o.id = order_items.order_id and p.role = 'customer'::public.user_role
    )
  );
drop policy if exists audit_customer_staff_read on public.audit_logs;
create policy audit_customer_staff_read on public.audit_logs for select to authenticated
  using (
    public.has_staff_permission('customers.manage') and entity_type = 'profile'
    and exists (select 1 from public.profiles p where p.id = audit_logs.entity_id and p.role = 'customer'::public.user_role)
  );

create or replace function public.admin_set_customer_active(p_customer_id uuid, p_active boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.has_staff_permission('customers.manage') then
    raise exception 'Customer management permission required' using errcode = '42501';
  end if;
  if p_customer_id is null or p_customer_id = auth.uid() then raise exception 'Invalid customer account'; end if;
  perform set_config('matjark.customer_status_rpc', 'on', true);
  update public.profiles set is_active = p_active, updated_at = now()
    where id = p_customer_id and role = 'customer'::public.user_role;
  if not found then return false; end if;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
    values(auth.uid(), case when p_active then 'customer_activated' else 'customer_deactivated' end,
      'profile', p_customer_id, jsonb_build_object('is_active', p_active));
  return true;
end;
$$;
revoke all on function public.admin_set_customer_active(uuid,boolean) from public, anon;
grant execute on function public.admin_set_customer_active(uuid,boolean) to authenticated;
