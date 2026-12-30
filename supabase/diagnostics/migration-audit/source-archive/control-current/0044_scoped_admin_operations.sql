-- Extend scoped staff grants only for domains with matching row and RPC enforcement.
alter table public.staff_permission_grants
  drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants
  add constraint staff_permission_grants_permission_key_check
  check (permission_key in (
    'catalog.manage','orders.manage','customers.manage','inventory.manage',
    'marketing.manage','shipping.manage','reports.view'
  ));

create or replace function public.has_staff_permission(p_permission text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when public.current_app_role() = 'super_admin'::public.user_role then true
    when public.current_app_role() <> 'admin'::public.user_role then false
    when p_permission not in (
      'catalog.manage','orders.manage','customers.manage','inventory.manage',
      'marketing.manage','shipping.manage','reports.view','stores.manage',
      'dashboard.view','payments.manage','notifications.manage','activity.read','system.manage'
    ) then false
    when not coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false) then true
    else exists (select 1 from public.staff_permission_grants g where g.profile_id=auth.uid() and g.permission_key=p_permission)
  end;
$$;

create or replace function public.set_staff_permissions(
  p_profile_id uuid, p_full_access boolean, p_permission_keys text[] default array[]::text[]
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_keys text[] := coalesce(p_permission_keys, array[]::text[]);
begin
  if public.current_app_role() <> 'super_admin'::public.user_role then raise exception 'Only the application owner can manage staff permissions' using errcode='42501'; end if;
  if p_profile_id is null or p_profile_id=auth.uid() then raise exception 'Invalid staff account' using errcode='22023'; end if;
  if exists (select 1 from unnest(v_keys) requested(permission_key) where requested.permission_key not in (
    'catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage','reports.view'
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

-- Inventory: permit stock reads and RPC adjustments, while preventing edits to product metadata.
drop policy if exists products_staff_inventory_read on public.products;
create policy products_staff_inventory_read on public.products for select to authenticated using (public.has_staff_permission('inventory.manage'));
drop policy if exists products_staff_inventory_update on public.products;
create policy products_staff_inventory_update on public.products for update to authenticated
  using (public.has_staff_permission('inventory.manage')) with check (public.has_staff_permission('inventory.manage'));
drop policy if exists inventory_movements_read on public.inventory_movements;
create policy inventory_movements_read on public.inventory_movements for select to authenticated
  using (public.is_admin() or public.has_staff_permission('inventory.manage') or public.owns_vendor(vendor_id));

drop function if exists public.enforce_inventory_staff_scope();
create function public.enforce_inventory_staff_scope()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if public.has_staff_permission('inventory.manage') and not public.has_staff_permission('catalog.manage')
    and (to_jsonb(new)-array['stock_quantity','updated_at']) is distinct from (to_jsonb(old)-array['stock_quantity','updated_at']) then
    raise exception 'Inventory managers may only change stock quantity' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_inventory_staff_scope() from public,anon,authenticated;
drop trigger if exists enforce_inventory_staff_scope on public.products;
create trigger enforce_inventory_staff_scope before update on public.products for each row execute function public.enforce_inventory_staff_scope();

create or replace function public.adjust_product_inventory(p_product_id uuid,p_delta integer,p_reason text)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare item public.products%rowtype; note text:=left(btrim(coalesce(p_reason,'')),240);
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_delta=0 or note='' then raise exception 'A non-zero quantity and reason are required'; end if;
  select * into item from public.products where id=p_product_id for update;
  if not found then raise exception 'Product not found' using errcode='P0002'; end if;
  if not public.has_staff_permission('inventory.manage') and not public.owns_vendor(item.vendor_id) then raise exception 'Store access required' using errcode='42501'; end if;
  if item.stock_quantity+p_delta<0 then raise exception 'Inventory cannot become negative' using errcode='23514'; end if;
  perform set_config('matjark.inventory_reason',note,true);
  update public.products set stock_quantity=stock_quantity+p_delta where id=item.id;
  return item.stock_quantity+p_delta;
end;
$$;
revoke all on function public.adjust_product_inventory(uuid,integer,text) from public,anon;
grant execute on function public.adjust_product_inventory(uuid,integer,text) to authenticated;

-- Marketing: banner and coupon writes are permission-scoped and coupon history remains read-only.
drop policy if exists banners_staff_marketing_manage on public.banners;
create policy banners_staff_marketing_manage on public.banners for all to authenticated
  using (public.has_staff_permission('marketing.manage')) with check (public.has_staff_permission('marketing.manage'));
drop policy if exists coupons_staff_marketing_manage on public.coupons;
create policy coupons_staff_marketing_manage on public.coupons for all to authenticated
  using (public.has_staff_permission('marketing.manage')) with check (public.has_staff_permission('marketing.manage'));
drop policy if exists coupon_usages_staff_marketing_read on public.coupon_usages;
create policy coupon_usages_staff_marketing_read on public.coupon_usages for select to authenticated
  using (public.has_staff_permission('marketing.manage'));
drop policy if exists products_staff_marketing_read on public.products;
create policy products_staff_marketing_read on public.products for select to authenticated
  using (public.has_staff_permission('marketing.manage'));
drop policy if exists vendors_staff_marketing_read on public.vendors;
create policy vendors_staff_marketing_read on public.vendors for select to authenticated
  using (public.has_staff_permission('marketing.manage') and status='approved'::public.approval_status);

-- Shipping configuration is isolated from store ownership, payments and system settings.
drop policy if exists delivery_zones_staff_shipping_manage on public.delivery_zones;
create policy delivery_zones_staff_shipping_manage on public.delivery_zones for all to authenticated
  using (public.has_staff_permission('shipping.manage')) with check (public.has_staff_permission('shipping.manage'));
drop policy if exists vendors_staff_shipping_read on public.vendors;
create policy vendors_staff_shipping_read on public.vendors for select to authenticated
  using (public.has_staff_permission('shipping.manage') and status='approved'::public.approval_status);

-- Analytics RPCs expose aggregated data only to explicitly granted report users.
create or replace function public.get_admin_dashboard_summary(p_from timestamptz,p_to timestamptz)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  if not public.has_staff_permission('reports.view') then raise exception 'Reports permission required' using errcode='42501'; end if;
  if p_from>=p_to then raise exception 'Invalid date range'; end if;
  select jsonb_build_object(
    'orders_total',(select count(*) from public.parent_orders o where o.created_at>=p_from and o.created_at<p_to),
    'orders_new',(select count(*) from public.orders o where o.status='pending' and o.created_at>=p_from and o.created_at<p_to),
    'orders_in_progress',(select count(*) from public.orders o where o.status in ('accepted','preparing','ready','out_for_delivery') and o.created_at>=p_from and o.created_at<p_to),
    'orders_completed',(select count(*) from public.orders o where o.status='delivered' and o.created_at>=p_from and o.created_at<p_to),
    'orders_cancelled',(select count(*) from public.orders o where o.status in ('cancelled','refunded') and o.created_at>=p_from and o.created_at<p_to),
    'sales_delivered',coalesce((select sum(o.total_amount) from public.orders o where o.status='delivered' and o.created_at>=p_from and o.created_at<p_to),0),
    'customers_total',(select count(*) from public.profiles p where p.role='customer'),
    'merchants_total',(select count(*) from public.vendors),
    'merchants_pending',(select count(*) from public.vendors v where v.status='pending'),
    'stores_open',(select count(*) from public.vendors v where v.status='approved' and v.is_open),
    'products_total',(select count(*) from public.products),
    'products_unavailable',(select count(*) from public.products p where not p.is_available or p.stock_quantity<=0),
    'payments_pending',(select count(*) from public.payments p where p.status='pending' and p.created_at>=p_from and p.created_at<p_to),
    'payments_collected',coalesce((select sum(p.amount) from public.payments p where p.status='paid' and p.created_at>=p_from and p.created_at<p_to),0),
    'payments_pending_amount',coalesce((select sum(p.amount) from public.payments p where p.status='pending' and p.created_at>=p_from and p.created_at<p_to),0)
  ) into result;
  return result;
end;
$$;
create or replace function public.get_admin_sales_series(p_from timestamptz,p_to timestamptz)
returns table(day date,order_count bigint,delivered_sales numeric)
language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if not public.has_staff_permission('reports.view') then raise exception 'Reports permission required' using errcode='42501'; end if;
  if p_from>=p_to then raise exception 'Invalid date range'; end if;
  return query with days as (
    select generate_series(date_trunc('day',p_from),date_trunc('day',p_to-interval '1 millisecond'),interval '1 day')::date as d
  ), totals as (
    select date_trunc('day',o.created_at)::date as d,count(*)::bigint as n,
      coalesce(sum(o.total_amount) filter(where o.status='delivered'),0)::numeric as sales
    from public.orders o where o.created_at>=p_from and o.created_at<p_to group by 1
  ) select days.d,coalesce(totals.n,0),coalesce(totals.sales,0) from days left join totals on totals.d=days.d order by days.d;
end;
$$;

-- Upload paths stay separated by permission domain.
drop policy if exists storage_store_media_upload on storage.objects;
create policy storage_store_media_upload on storage.objects for insert to authenticated
with check (
  bucket_id in ('store-media','product-media') and (
    public.is_admin()
    or (bucket_id='product-media' and public.has_staff_permission('catalog.manage') and (storage.foldername(name))[1]='admin')
    or (bucket_id='store-media' and public.has_staff_permission('catalog.manage') and (storage.foldername(name))[1]='admin' and (storage.foldername(name))[2]='categories')
    or (bucket_id='store-media' and public.has_staff_permission('marketing.manage') and (storage.foldername(name))[1]='admin' and (storage.foldername(name))[2]='banners')
    or case when (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then public.owns_vendor(((storage.foldername(name))[1])::uuid) else false end
  )
);
-- Supporting lookups for the scoped screens.
drop policy if exists vendors_staff_inventory_read on public.vendors;
create policy vendors_staff_inventory_read on public.vendors for select to authenticated
  using (public.has_staff_permission('inventory.manage') and status='approved'::public.approval_status);

create or replace function public.get_admin_coupon_summaries()
returns table(coupon_id uuid,usage_count bigint,discount_total numeric)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('marketing.manage') then raise exception 'Marketing permission required' using errcode='42501'; end if;
  return query select u.coupon_id,count(*)::bigint,coalesce(sum(u.discount_amount),0)::numeric from public.coupon_usages u group by u.coupon_id;
end;
$$;

