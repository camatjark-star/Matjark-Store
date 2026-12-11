alter table public.staff_permission_grants
  drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants
  add constraint staff_permission_grants_permission_key_check check (permission_key in (
    'catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage',
    'reports.view','payments.manage','stores.manage','support.manage','commissions.manage','settlements.manage','system.manage'
  ));

create or replace function public.set_staff_permissions(
  p_profile_id uuid,p_full_access boolean,p_permission_keys text[] default array[]::text[]
) returns boolean language plpgsql security definer set search_path='' as $$
declare v_keys text[]:=coalesce(p_permission_keys,array[]::text[]);
begin
  if public.current_app_role()<>'super_admin'::public.user_role then raise exception 'Only the application owner can manage staff permissions' using errcode='42501'; end if;
  if p_profile_id is null or p_profile_id=auth.uid() then raise exception 'Invalid staff account' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) x where x not in ('catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage','reports.view','payments.manage','stores.manage','support.manage','commissions.manage','settlements.manage','system.manage')) then raise exception 'Unsupported staff permission' using errcode='22023'; end if;
  if p_full_access and cardinality(v_keys)>0 then raise exception 'Full access cannot include scoped permission values' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) x group by x having count(*)>1) then raise exception 'Duplicate staff permissions are not allowed' using errcode='22023'; end if;
  perform 1 from public.profiles where id=p_profile_id and role='admin'::public.user_role for update;
  if not found then raise exception 'Staff account not found' using errcode='P0002'; end if;
  delete from public.staff_permission_grants where profile_id=p_profile_id;
  update public.profiles set staff_permissions_enforced=not p_full_access,updated_at=now() where id=p_profile_id;
  if not p_full_access and cardinality(v_keys)>0 then
    insert into public.staff_permission_grants(profile_id,permission_key,granted_by)
    select p_profile_id,x,auth.uid() from unnest(v_keys) x;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'staff_permissions_updated','profile',p_profile_id,jsonb_build_object('full_access',p_full_access,'permissions',v_keys));
  return true;
end $$;
