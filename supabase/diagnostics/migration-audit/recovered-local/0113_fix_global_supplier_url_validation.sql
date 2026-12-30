-- Replace the supplier RPC URL validation with deterministic string checks.
-- This avoids invalid regular-expression failures (SQLSTATE 2201B) while
-- preserving HTTPS-only public profile URLs and the provider allow-list.

create or replace function public.create_global_dropship_supplier(p_provider_id text,p_display_name text,p_external_supplier_id text,p_source_country text,p_public_profile_url text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := auth.uid();
  v_id uuid;
  v_name text := btrim(coalesce(p_display_name,''));
  v_external text := nullif(btrim(coalesce(p_external_supplier_id,'')),'');
  v_country text := upper(btrim(coalesce(p_source_country,'')));
  v_url text := nullif(btrim(coalesce(p_public_profile_url,'')),'');
begin
  if v_actor is null or not public.is_active_account() or not (
    public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage')
  ) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;

  if p_provider_id is null
    or p_provider_id not in ('aliexpress','alibaba','dsers','cj','1688','temu')
    or char_length(v_name) not between 2 and 160
    or (v_external is not null and char_length(v_external)>200)
    or (v_country<>'' and char_length(v_country)<>2)
    or (v_country<>'' and upper(v_country)<>v_country)
  then
    raise exception 'Global supplier input is invalid' using errcode='22023';
  end if;

  if v_url is not null and (
    char_length(v_url)>500
    or lower(left(v_url,8))<>'https://'
    or position(' ' in v_url)>0
    or position(E'\t' in v_url)>0
    or position(E'\n' in v_url)>0
    or position('@' in substring(v_url from 9))>0
  ) then
    raise exception 'Global supplier public profile URL is invalid' using errcode='22023';
  end if;

  insert into public.global_dropship_suppliers(
    provider_id,external_supplier_id,display_name,public_profile_url,source_country,created_by
  ) values (
    p_provider_id,v_external,v_name,v_url,nullif(v_country,''),v_actor
  ) returning id into v_id;

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values (
    v_actor,'global_supplier_created','global_dropship_supplier',v_id,
    jsonb_build_object(
      'provider_id',p_provider_id,
      'source_country',nullif(v_country,''),
      'external_supplier_id_present',v_external is not null
    )
  );

  return v_id;
end;
$$;

revoke all on function public.create_global_dropship_supplier(text,text,text,text,text) from public,anon;
grant execute on function public.create_global_dropship_supplier(text,text,text,text,text) to authenticated;
