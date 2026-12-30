-- Extend the existing global dropshipping provider registry. This migration is
-- additive, guarded, and must be applied only to an isolated/test database
-- until it has been reviewed for the target deployment.
do $$
declare
  v_constraint text;
  v_function regprocedure;
  v_definition text;
  v_updated text;
  v_patch_count integer;
  v_old text := 'in (''aliexpress'',''alibaba'',''dsers'')';
  v_new text := 'in (''aliexpress'',''alibaba'',''dsers'',''cj'',''1688'',''temu'')';
begin
  select c.conname into v_constraint
  from pg_constraint c
  where c.conrelid = 'public.global_dropship_providers'::regclass
    and c.contype = 'c'
    and pg_get_constraintdef(c.oid) ilike '%aliexpress%'
    and pg_get_constraintdef(c.oid) ilike '%alibaba%'
    and pg_get_constraintdef(c.oid) ilike '%dsers%'
  limit 1;
  if v_constraint is not null then
    execute format('alter table public.global_dropship_providers drop constraint %I', v_constraint);
  end if;
  if not exists (
    select 1 from pg_constraint c
    where c.conrelid = 'public.global_dropship_providers'::regclass
      and c.conname = 'global_dropship_providers_supported_ids_check'
  ) then
    alter table public.global_dropship_providers
      add constraint global_dropship_providers_supported_ids_check
      check (id in ('aliexpress','alibaba','dsers','cj','1688','temu'));
  end if;

  -- The original migration used a provider allow-list in five security-definer
  -- functions. Extend those exact guards and fail closed if the installed
  -- definitions have drifted from the reviewed migration source.
  foreach v_function in array array[
    'public.create_global_dropship_supplier(text,text,text,text,text)'::regprocedure,
    'public.upsert_global_price_rule(text,text,uuid,text,numeric,boolean)'::regprocedure,
    'public.enqueue_global_dropshipping_job(text,text,jsonb,text)'::regprocedure,
    'public.save_global_provider_credential(text,text)'::regprocedure,
    'public.create_global_catalog_product(jsonb)'::regprocedure
  ] loop
    v_definition := pg_get_functiondef(v_function);
    v_updated := replace(v_definition, v_old, v_new);
    if v_updated = v_definition then
      raise exception 'Expected provider guard was not found in %; migration stopped without patching that function', v_function;
    end if;
    execute v_updated;
  end loop;

  v_function := 'public.create_global_catalog_product(jsonb)'::regprocedure;
  v_patch_count := 0;
  v_definition := pg_get_functiondef(v_function);
  v_updated := replace(v_definition,
    'v_currency text:=upper(p_input->>''supplier_currency'');',
    'v_currency text:=upper(p_input->>''supplier_currency''); v_import_source text:=coalesce(nullif(p_input->>''source_type'',''''),''manual'');');
  v_patch_count := v_patch_count + case when v_updated <> v_definition then 1 else 0 end;
  v_definition := v_updated;
  v_updated := replace(v_definition,
    'values(v_provider,v_supplier,''manual'',''completed'',''manual:''||v_product::text,1,1,v_actor,now());',
    'values(v_provider,v_supplier,v_import_source,''completed'',''manual:''||v_product::text,1,1,v_actor,now());');
  v_patch_count := v_patch_count + case when v_updated <> v_definition then 1 else 0 end;
  v_definition := v_updated;
  v_updated := replace(v_definition,
    '''source_type'',''manual'',''loss_approved''',
    '''source_type'',v_import_source,''loss_approved''');
  v_patch_count := v_patch_count + case when v_updated <> v_definition then 1 else 0 end;
  if v_patch_count <> 3 then
    raise exception 'Expected import source fields were not found in create_global_catalog_product; migration stopped';
  end if;
  execute v_updated;
end;
$$;

insert into public.global_dropship_providers(id, display_name, integration_status, capabilities, public_status_message)
values
  ('cj','CJdropshipping','awaiting_access','{}'::jsonb,'يلزم حفظ API Key من صفحة API في حساب CJ ثم اختبار اتصال فعلي.'),
  ('1688','1688','awaiting_access','{}'::jsonb,'بانتظار اعتماد موفر وواجهة API رسمية.'),
  ('temu','Temu','awaiting_access','{}'::jsonb,'بانتظار اعتماد موفر وواجهة API رسمية.')
on conflict (id) do nothing;

create or replace function public.set_global_provider_connection_status(
  p_provider_id text,
  p_status text,
  p_error_code text default null
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := auth.uid();
  v_message text;
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('system.manage')) then
    raise exception 'System management permission required' using errcode='42501';
  end if;
  if p_provider_id is null or p_status not in ('awaiting_access','credentials_saved','connected','error','unsupported')
    or (p_error_code is not null and p_error_code !~ '^[A-Z0-9_]{1,80}$') then
    raise exception 'Provider status input is invalid' using errcode='22023';
  end if;
  if p_provider_id='cj' and p_status='unsupported' then
    raise exception 'CJ official API is not marked unsupported' using errcode='22023';
  end if;
  v_message := case p_status
    when 'connected' then 'تم اختبار واجهة المورد بنجاح من الخادم.'
    when 'credentials_saved' then 'حُفظت بيانات الربط المشفرة ولم ينجح اختبار اتصال بعد.'
    when 'error' then 'فشل اختبار اتصال المورد؛ راجع رمز الحالة الآمن في لوحة الإدارة.'
    when 'unsupported' then 'واجهة المورد الحالية غير معتمدة لهذا المسار.'
    else 'بانتظار بيانات اعتماد المورد أو صلاحية API.'
  end;
  update public.global_dropship_providers
    set integration_status=p_status,
        public_status_message=v_message,
        last_error_code=case when p_status='error' then p_error_code else null end,
        last_verified_at=case when p_status='connected' then now() else last_verified_at end,
        updated_at=now()
    where id=p_provider_id;
  if not found then raise exception 'Provider was not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(v_actor,'global_provider_connection_status_changed','global_dropship_provider',
      jsonb_build_object('provider_id',p_provider_id,'status',p_status,'error_code',case when p_status='error' then p_error_code else null end));
  return true;
end;
$$;
revoke all on function public.set_global_provider_connection_status(text,text,text) from public,anon;
grant execute on function public.set_global_provider_connection_status(text,text,text) to authenticated;

create or replace function public.remove_global_provider_credential(p_provider_id text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid := auth.uid();
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('system.manage')) then
    raise exception 'System management permission required' using errcode='42501';
  end if;
  if p_provider_id is null or not exists(select 1 from public.global_dropship_providers where id=p_provider_id) then
    raise exception 'Provider was not found' using errcode='P0002';
  end if;
  delete from public.global_provider_credentials where provider_id=p_provider_id;
  update public.global_dropship_providers set integration_status='awaiting_access',last_error_code=null,
    public_status_message='بيانات الربط غير محفوظة؛ أعد إعدادها واختبارها لتفعيل الاتصال.',updated_at=now()
    where id=p_provider_id;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(v_actor,'global_provider_credentials_removed','global_dropship_provider',jsonb_build_object('provider_id',p_provider_id));
  return true;
end;
$$;
revoke all on function public.remove_global_provider_credential(text) from public,anon;
grant execute on function public.remove_global_provider_credential(text) to authenticated;

-- Saving a replacement key invalidates the previous Connected claim until a
-- fresh authenticated business request succeeds.
create or replace function public.save_global_provider_credential(p_provider_id text,p_ciphertext text)
returns text language plpgsql security definer set search_path='' as $$
declare v_cipher bytea;
begin
  if not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('system.manage')) then
    raise exception 'System management permission required' using errcode='42501';
  end if;
  if p_provider_id is null or p_ciphertext is null or length(p_ciphertext)<40 or length(p_ciphertext)>12000
    or p_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' or not exists(select 1 from public.global_dropship_providers where id=p_provider_id and integration_status<>'unsupported') then
    raise exception 'Provider credential payload is invalid' using errcode='22023';
  end if;
  v_cipher:=decode(p_ciphertext,'base64');
  if octet_length(v_cipher)<30 or substring(v_cipher from 1 for 1)<>decode('01','hex') then
    raise exception 'Provider credential must use the encrypted vault format' using errcode='22023';
  end if;
  insert into public.global_provider_credentials(provider_id,ciphertext,updated_by)
    values(p_provider_id,v_cipher,auth.uid())
    on conflict(provider_id) do update set ciphertext=excluded.ciphertext,updated_by=excluded.updated_by,updated_at=now();
  update public.global_dropship_providers set integration_status='credentials_saved',last_error_code=null,
    public_status_message='حُفظت بيانات الربط المشفرة ولم ينجح اختبار اتصال بعد.',updated_at=now() where id=p_provider_id;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(auth.uid(),'global_provider_credentials_saved','global_dropship_provider',jsonb_build_object('provider_id',p_provider_id,'secret_value_logged',false));
  return 'credentials_saved';
end;
$$;
revoke all on function public.save_global_provider_credential(text,text) from public,anon;
grant execute on function public.save_global_provider_credential(text,text) to authenticated;

-- A CJ product imported through its API cannot be published if any stocked
-- variant lacks an unexpired, server-issued quote that is stored with its cost.
create or replace function public.guard_cj_global_shipping_quote()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.source_status='published' and new.provider_id='cj' and new.original_payload->>'import_method'='cj_api' then
    if jsonb_typeof(new.source_variants)<>'array' or jsonb_array_length(new.source_variants)=0 then
      raise exception 'CJ product has no reviewed variants' using errcode='23514';
    end if;
    if exists(
      select 1 from jsonb_array_elements(new.source_variants) as variant(value)
      where coalesce(nullif(variant.value->>'stock_quantity','')::integer,0)>0
        and coalesce((variant.value->'source_cost_snapshot'->>'shipping_quote_verified')::boolean,false) is not true
    ) then
      raise exception 'CJ product shipping quote is missing for a stocked variant' using errcode='23514';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists global_cj_shipping_quote_guard on public.global_product_sources;
create trigger global_cj_shipping_quote_guard
before update of source_status on public.global_product_sources
for each row execute function public.guard_cj_global_shipping_quote();
