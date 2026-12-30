begin;

create table if not exists public.global_import_lists (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 100),
  status text not null default 'active' check (status in ('active','archived')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists global_import_lists_name_unique_idx
  on public.global_import_lists (lower(btrim(name)));

create table if not exists public.global_import_list_products (
  list_id uuid not null references public.global_import_lists(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  added_by uuid references public.profiles(id) on delete set null,
  added_at timestamptz not null default now(),
  primary key (list_id, product_id)
);
create index if not exists global_import_list_products_product_idx
  on public.global_import_list_products(product_id, added_at desc);

create table if not exists public.global_product_import_attempts (
  id uuid primary key default gen_random_uuid(),
  list_id uuid references public.global_import_lists(id) on delete set null,
  provider_id text not null references public.global_dropship_providers(id),
  external_product_id text not null check (length(btrim(external_product_id)) between 1 and 200),
  product_id uuid references public.products(id) on delete set null,
  status text not null check (status in ('imported','duplicate','failed','needs_review')),
  error_code text check (error_code is null or error_code ~ '^[A-Z0-9_]{1,80}$'),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists global_product_import_attempts_list_idx
  on public.global_product_import_attempts(list_id, created_at desc);
create index if not exists global_product_import_attempts_status_idx
  on public.global_product_import_attempts(status, created_at desc);

create table if not exists public.global_translation_settings (
  id text primary key check (id='product_localization'),
  ciphertext bytea not null,
  endpoint text not null check (endpoint in ('https://api.deepl.com/v2/translate','https://api-free.deepl.com/v2/translate')),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.global_product_sources
  add column if not exists localized_payload jsonb not null default '{}'::jsonb,
  add column if not exists translation_status text not null default 'needs_review',
  add column if not exists translation_error_code text,
  add column if not exists translation_updated_at timestamptz;
alter table public.global_product_sources
  drop constraint if exists global_product_sources_translation_status_check;
alter table public.global_product_sources
  add constraint global_product_sources_translation_status_check
  check (translation_status in ('needs_review','pending','translating','complete','partial','failed'));

alter table public.global_import_lists enable row level security;
alter table public.global_import_list_products enable row level security;
alter table public.global_product_import_attempts enable row level security;
alter table public.global_translation_settings enable row level security;
revoke all on public.global_import_lists, public.global_import_list_products, public.global_product_import_attempts, public.global_translation_settings from anon, authenticated;
grant all on public.global_translation_settings to service_role;

drop policy if exists global_import_lists_admin_read on public.global_import_lists;
create policy global_import_lists_admin_read on public.global_import_lists for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));
drop policy if exists global_import_list_products_admin_read on public.global_import_list_products;
create policy global_import_list_products_admin_read on public.global_import_list_products for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));
drop policy if exists global_product_import_attempts_admin_read on public.global_product_import_attempts;
create policy global_product_import_attempts_admin_read on public.global_product_import_attempts for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));
grant select on public.global_import_lists, public.global_import_list_products, public.global_product_import_attempts to authenticated;

create or replace function public.create_global_import_list(p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_name,''))) not between 1 and 100 then raise exception 'Import list name is invalid' using errcode='22023'; end if;
  insert into public.global_import_lists(name,created_by) values(btrim(p_name),v_actor) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_import_list_created','global_import_list',v_id,jsonb_build_object('name',btrim(p_name)));
  return v_id;
end;
$$;
revoke all on function public.create_global_import_list(text) from public,anon;
grant execute on function public.create_global_import_list(text) to authenticated;

create or replace function public.rename_global_import_list(p_list_id uuid,p_name text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_list_id is null or length(btrim(coalesce(p_name,''))) not between 1 and 100 then raise exception 'Import list input is invalid' using errcode='22023'; end if;
  update public.global_import_lists set name=btrim(p_name),updated_at=now() where id=p_list_id;
  if not found then raise exception 'Import list was not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_import_list_renamed','global_import_list',p_list_id,jsonb_build_object('name',btrim(p_name)));
  return true;
end;
$$;
revoke all on function public.rename_global_import_list(uuid,text) from public,anon;
grant execute on function public.rename_global_import_list(uuid,text) to authenticated;

create or replace function public.delete_global_import_list(p_list_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_name text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  delete from public.global_import_lists where id=p_list_id returning name into v_name;
  if not found then raise exception 'Import list was not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_import_list_deleted','global_import_list',p_list_id,jsonb_build_object('name',v_name));
  return true;
end;
$$;
revoke all on function public.delete_global_import_list(uuid) from public,anon;
grant execute on function public.delete_global_import_list(uuid) to authenticated;

create or replace function public.set_global_import_list_status(p_list_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_status is null or p_status not in ('active','archived') then raise exception 'Import list status is invalid' using errcode='22023'; end if;
  update public.global_import_lists set status=p_status,updated_at=now() where id=p_list_id;
  if not found then raise exception 'Import list was not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_import_list_status_changed','global_import_list',p_list_id,jsonb_build_object('status',p_status));
  return true;
end;
$$;
revoke all on function public.set_global_import_list_status(uuid,text) from public,anon;
grant execute on function public.set_global_import_list_status(uuid,text) to authenticated;

create or replace function public.link_global_product_to_import_list(p_list_id uuid,p_product_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_inserted_count integer:=0;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_list_id is null or p_product_id is null or not exists(select 1 from public.global_import_lists where id=p_list_id and status='active')
    or not exists(select 1 from public.global_product_sources where product_id=p_product_id) then
    raise exception 'Import list product input is invalid' using errcode='22023';
  end if;
  insert into public.global_import_list_products(list_id,product_id,added_by) values(p_list_id,p_product_id,v_actor)
    on conflict(list_id,product_id) do nothing;
  get diagnostics v_inserted_count = row_count;
  return v_inserted_count>0;
end;
$$;
revoke all on function public.link_global_product_to_import_list(uuid,uuid) from public,anon;
grant execute on function public.link_global_product_to_import_list(uuid,uuid) to authenticated;

create or replace function public.unlink_global_product_from_import_list(p_list_id uuid,p_product_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  delete from public.global_import_list_products where list_id=p_list_id and product_id=p_product_id;
  return found;
end;
$$;
revoke all on function public.unlink_global_product_from_import_list(uuid,uuid) from public,anon;
grant execute on function public.unlink_global_product_from_import_list(uuid,uuid) to authenticated;

create or replace function public.move_global_product_between_import_lists(p_product_id uuid,p_from_list_id uuid,p_to_list_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_from_list_id=p_to_list_id or not exists(select 1 from public.global_import_lists where id=p_to_list_id and status='active')
    or not exists(select 1 from public.global_import_list_products where list_id=p_from_list_id and product_id=p_product_id) then
    raise exception 'Import list move input is invalid' using errcode='22023';
  end if;
  insert into public.global_import_list_products(list_id,product_id,added_by) values(p_to_list_id,p_product_id,v_actor)
    on conflict(list_id,product_id) do nothing;
  delete from public.global_import_list_products where list_id=p_from_list_id and product_id=p_product_id;
  return true;
end;
$$;
revoke all on function public.move_global_product_between_import_lists(uuid,uuid,uuid) from public,anon;
grant execute on function public.move_global_product_between_import_lists(uuid,uuid,uuid) to authenticated;

create or replace function public.record_global_product_import_attempt(
  p_list_id uuid,p_provider_id text,p_external_product_id text,p_product_id uuid,p_status text,p_error_code text default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_provider_id not in ('aliexpress','cj','alibaba','dsers','1688','temu') or length(btrim(coalesce(p_external_product_id,''))) not between 1 and 200
    or p_status not in ('imported','duplicate','failed','needs_review') or (p_error_code is not null and p_error_code !~ '^[A-Z0-9_]{1,80}$') then
    raise exception 'Import attempt input is invalid' using errcode='22023';
  end if;
  insert into public.global_product_import_attempts(list_id,provider_id,external_product_id,product_id,status,error_code,created_by)
    values(p_list_id,p_provider_id,btrim(p_external_product_id),p_product_id,p_status,p_error_code,v_actor) returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.record_global_product_import_attempt(uuid,text,text,uuid,text,text) from public,anon;
grant execute on function public.record_global_product_import_attempt(uuid,text,text,uuid,text,text) to authenticated;

create or replace function public.create_global_catalog_product_with_metadata_to_list(
  p_input jsonb,p_images jsonb,p_variants jsonb,p_price jsonb,p_idempotency_key text,
  p_list_id uuid,p_localized_payload jsonb,p_translation_status text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_product_id uuid;
begin
  if p_list_id is null or p_status is null or not exists(select 1 from public.global_import_lists where id=p_list_id and status='active')
    or jsonb_typeof(coalesce(p_localized_payload,'{}'::jsonb))<>'object'
    or octet_length(coalesce(p_localized_payload,'{}'::jsonb)::text)>65536
    or coalesce(p_localized_payload,'{}'::jsonb)::text ~* '"(access[_-]?token|refresh[_-]?token|client[_-]?secret|password|api[_-]?key)"[[:space:]]*:'
    or p_translation_status is null or p_translation_status not in ('needs_review','pending','complete','partial','failed') then
    raise exception 'Global import list or translation input is invalid' using errcode='22023';
  end if;
  v_product_id:=public.create_global_catalog_product_with_metadata(p_input,p_images,p_variants,p_price,p_idempotency_key);
  update public.global_product_sources set localized_payload=coalesce(p_localized_payload,'{}'::jsonb),translation_status=p_translation_status,
    translation_error_code=case when p_translation_status='failed' then 'TRANSLATION_FAILED' else null end,
    translation_updated_at=case when p_translation_status='complete' then now() else null end
    where product_id=v_product_id;
  perform public.link_global_product_to_import_list(p_list_id,v_product_id);
  return v_product_id;
end;
$$;
revoke all on function public.create_global_catalog_product_with_metadata_to_list(jsonb,jsonb,jsonb,jsonb,text,uuid,jsonb,text) from public,anon;
grant execute on function public.create_global_catalog_product_with_metadata_to_list(jsonb,jsonb,jsonb,jsonb,text,uuid,jsonb,text) to authenticated;

create or replace function public.update_global_product_presentation_with_localization(
  p_product_id uuid,p_name jsonb,p_description jsonb,p_category_id uuid,p_images jsonb,
  p_sale_price numeric,p_discount_price numeric,p_eta_min integer,p_eta_max integer,p_return_policy jsonb,
  p_variant_names jsonb,p_localized_payload jsonb,p_translation_status text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_row jsonb; v_id uuid; v_name jsonb;
begin
  if jsonb_typeof(p_variant_names)<>'array' or jsonb_array_length(p_variant_names)>100
    or jsonb_typeof(coalesce(p_localized_payload,'{}'::jsonb))<>'object' or octet_length(coalesce(p_localized_payload,'{}'::jsonb)::text)>65536
    or coalesce(p_localized_payload,'{}'::jsonb)::text ~* '"(access[_-]?token|refresh[_-]?token|client[_-]?secret|password|api[_-]?key)"[[:space:]]*:'
    or p_translation_status is null or p_translation_status not in ('complete','partial','needs_review')
    or exists(select 1 from jsonb_array_elements(p_variant_names) item(value) group by item.value->>'id' having count(*)>1) then
    raise exception 'Global product localization input is invalid' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(p_variant_names) item(value)
    where jsonb_typeof(item.value)<>'object' or coalesce(item.value->>'id','') !~ '^[0-9a-f-]{36}$'
      or jsonb_typeof(item.value->'name')<>'object' or length(btrim(coalesce(item.value->'name'->>'ar','')))<1
      or length(btrim(coalesce(item.value->'name'->>'en','')))<1) then
    raise exception 'Global product variant name input is invalid' using errcode='22023';
  end if;
  perform public.update_global_product_presentation(p_product_id,p_name,p_description,p_category_id,p_images,
    p_sale_price,p_discount_price,p_eta_min,p_eta_max,p_return_policy);
  if (select count(*) from public.product_variants where product_id=p_product_id)
    <> jsonb_array_length(p_variant_names) then
    raise exception 'Global product variants changed while editing' using errcode='40001';
  end if;
  for v_row in select value from jsonb_array_elements(p_variant_names) loop
    v_id:=(v_row->>'id')::uuid; v_name:=v_row->'name';
    update public.product_variants set name=v_name
      where id=v_id and product_id=p_product_id;
    if not found then raise exception 'Global product variant was not found' using errcode='P0002'; end if;
  end loop;
  update public.global_product_sources set localized_payload=coalesce(p_localized_payload,'{}'::jsonb),
    translation_status=p_translation_status,
    translation_error_code=null,translation_updated_at=now(),updated_at=now()
    where product_id=p_product_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_localization_updated','product',p_product_id,jsonb_build_object('variant_count',jsonb_array_length(p_variant_names)));
  return true;
end;
$$;
revoke all on function public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text) from public,anon;
grant execute on function public.update_global_product_presentation_with_localization(uuid,jsonb,jsonb,uuid,jsonb,numeric,numeric,integer,integer,jsonb,jsonb,jsonb,text) to authenticated;

create or replace function public.claim_global_product_translation(p_product_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_claimed uuid; v_result jsonb;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  update public.global_product_sources set translation_status='translating',translation_error_code=null,translation_updated_at=now(),updated_at=now()
    where product_id=p_product_id and (translation_status in ('needs_review','pending','partial','failed')
      or (translation_status='translating' and translation_updated_at < now()-interval '10 minutes'))
    returning product_id into v_claimed;
  if not found then return null; end if;
  select jsonb_build_object(
      'product_id',p.id,'name',p.name,'description',p.description,
      'original_name',s.original_name,'original_description',s.original_description,
      'original_payload',s.original_payload,'source_variants',s.source_variants,
      'localized_payload',s.localized_payload
    ) into v_result
    from public.global_product_sources s join public.products p on p.id=s.product_id
    where s.product_id=v_claimed and p.catalog_scope='global';
  return v_result;
end;
$$;
revoke all on function public.claim_global_product_translation(uuid) from public,anon;
grant execute on function public.claim_global_product_translation(uuid) to authenticated;

create or replace function public.fail_global_product_translation_claim(p_product_id uuid,p_error_code text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_error_code is null or p_error_code !~ '^[A-Z0-9_]{1,80}$' then raise exception 'Translation error code is invalid' using errcode='22023'; end if;
  update public.global_product_sources set translation_status='failed',translation_error_code=p_error_code,
    translation_updated_at=now(),updated_at=now()
    where product_id=p_product_id and translation_status='translating';
  return found;
end;
$$;
revoke all on function public.fail_global_product_translation_claim(uuid,text) from public,anon;
grant execute on function public.fail_global_product_translation_claim(uuid,text) to authenticated;

create or replace function public.save_global_product_translation(
  p_product_id uuid,p_name jsonb,p_description jsonb,p_variant_names jsonb,
  p_localized_payload jsonb,p_status text,p_error_code text default null
)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_status text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if jsonb_typeof(p_name)<>'object' or length(btrim(coalesce(p_name->>'ar','')))<2 or jsonb_typeof(p_description)<>'object'
    or jsonb_typeof(p_variant_names)<>'array' or jsonb_array_length(p_variant_names)>100
    or jsonb_typeof(coalesce(p_localized_payload,'{}'::jsonb))<>'object'
    or octet_length(coalesce(p_localized_payload,'{}'::jsonb)::text)>65536
    or coalesce(p_localized_payload,'{}'::jsonb)::text ~* '"(access[_-]?token|refresh[_-]?token|client[_-]?secret|password|api[_-]?key)"[[:space:]]*:'
    or p_status is null or p_status not in ('complete','partial','needs_review','failed')
    or (p_error_code is not null and p_error_code !~ '^[A-Z0-9_]{1,80}$') then
    raise exception 'Global product translation input is invalid' using errcode='22023';
  end if;
  perform 1 from public.global_product_sources where product_id=p_product_id and translation_status='translating' for update;
  if not found then raise exception 'Global product translation claim was lost' using errcode='40001'; end if;
  if exists(select 1 from jsonb_array_elements(p_variant_names) item(value)
    where jsonb_typeof(item.value)<>'object' or coalesce(item.value->>'id','') !~ '^[0-9a-f-]{36}$'
      or jsonb_typeof(item.value->'name')<>'object' or length(btrim(coalesce(item.value->'name'->>'ar','')))<1
      or length(btrim(coalesce(item.value->'name'->>'en','')))<1) then
    raise exception 'Global product variant translation input is invalid' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(p_variant_names) item(value) group by item.value->>'id' having count(*)>1) then
    raise exception 'Global product variant translation input is invalid' using errcode='22023';
  end if;
  if (select count(*) from public.product_variants where product_id=p_product_id)
    <> jsonb_array_length(p_variant_names) then
    raise exception 'Global product variants changed while translating' using errcode='40001';
  end if;
  update public.products set name=p_name,description=p_description,updated_at=now()
    where id=p_product_id and catalog_scope='global';
  if not found then raise exception 'Global product was not found' using errcode='P0002'; end if;
  for v_status in select item.value->>'id' from jsonb_array_elements(p_variant_names) item(value) loop
    update public.product_variants pv set name=entry.value->'name'
      from jsonb_array_elements(p_variant_names) entry(value)
      where pv.product_id=p_product_id and pv.id=(entry.value->>'id')::uuid and entry.value->>'id'=v_status;
    if not found then raise exception 'Global product variant was not found' using errcode='P0002'; end if;
  end loop;
  update public.global_product_sources set localized_payload=coalesce(p_localized_payload,'{}'::jsonb),
    translation_status=p_status,translation_error_code=p_error_code,translation_updated_at=now(),updated_at=now()
    where product_id=p_product_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_translation_saved','product',p_product_id,jsonb_build_object('status',p_status,'error_code',p_error_code));
  return true;
end;
$$;
revoke all on function public.save_global_product_translation(uuid,jsonb,jsonb,jsonb,jsonb,text,text) from public,anon;
grant execute on function public.save_global_product_translation(uuid,jsonb,jsonb,jsonb,jsonb,text,text) to authenticated;

commit;
