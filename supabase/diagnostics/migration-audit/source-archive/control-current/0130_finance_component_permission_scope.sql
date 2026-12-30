create or replace function public.enforce_scoped_store_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mutable_fields text[] := array[
    'business_name','owner_name','slug','description','phone','email','additional_phones',
    'store_address','city','region','latitude','longitude','logo_url','banner_url',
    'specialization','social_links','category_id','is_open','updated_at'
  ];
begin
  if public.current_app_role() = 'admin'::public.user_role
    and coalesce((select p.staff_permissions_enforced from public.profiles p where p.id = auth.uid()), false)
    and public.has_staff_permission('stores.manage')
    and not public.is_admin()
  then
    if old.status not in ('approved'::public.approval_status, 'pending'::public.approval_status) then
      raise exception 'Scoped store staff may only edit approved or pending stores' using errcode = '42501';
    end if;
    if public.has_staff_permission('settlements.manage') then
      v_mutable_fields := v_mutable_fields || array[
        'finance_include_tax','finance_include_delivery','finance_include_service_fee'
      ];
    end if;
    if (to_jsonb(new) - v_mutable_fields) is distinct from (to_jsonb(old) - v_mutable_fields) then
      raise exception 'Scoped store staff may only edit authorized store fields' using errcode = '42501';
    end if;
    if new.category_id is distinct from old.category_id and (new.category_id is null or not exists(
      select 1 from public.vendor_categories vc where vc.vendor_id = new.id and vc.category_id = new.category_id
    )) then
      raise exception 'Primary store category must be assigned to the store' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_scoped_store_fields() from public, anon, authenticated;
notify pgrst, 'reload schema';
