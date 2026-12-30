begin;

-- Global catalog rows live in the existing sellable catalog, with an explicit
-- scope and no merchant owner. Local catalog rows keep their current ownership.
alter table public.products alter column vendor_id drop not null;
alter table public.products add column if not exists catalog_scope text not null default 'local';
alter table public.products add column if not exists global_eta_days_min integer;
alter table public.products add column if not exists global_eta_days_max integer;
alter table public.products add column if not exists global_return_policy jsonb not null default '{}'::jsonb;
alter table public.products drop constraint if exists products_catalog_scope_owner_check;
alter table public.products add constraint products_catalog_scope_owner_check
  check ((catalog_scope='local' and vendor_id is not null) or (catalog_scope='global' and vendor_id is null));
alter table public.products drop constraint if exists products_global_eta_check;
alter table public.products add constraint products_global_eta_check
  check (catalog_scope='local' or (global_eta_days_min is not null and global_eta_days_min>=0
    and global_eta_days_max is not null and global_eta_days_max>=global_eta_days_min));
create index if not exists products_global_public_idx
  on public.products(category_id,created_at desc,id) where catalog_scope='global' and is_available;

alter table public.carts alter column vendor_id drop not null;
alter table public.carts drop constraint if exists carts_vendor_scope_coupon_check;
alter table public.carts add constraint carts_vendor_scope_coupon_check check (vendor_id is not null or coupon_id is null);
create unique index if not exists carts_user_global_unique on public.carts(user_id) where vendor_id is null;

alter table public.orders alter column vendor_id drop not null;
alter table public.orders add column if not exists fulfillment_type text not null default 'local';
alter table public.orders drop constraint if exists orders_fulfillment_type_check;
alter table public.orders add constraint orders_fulfillment_type_check check (fulfillment_type in ('local','global'));
alter table public.orders drop constraint if exists orders_fulfillment_owner_check;
alter table public.orders add constraint orders_fulfillment_owner_check
  check ((fulfillment_type='local' and vendor_id is not null) or (fulfillment_type='global' and vendor_id is null));
alter table public.orders drop constraint if exists orders_delivery_driver_type_check;
alter table public.orders add constraint orders_delivery_driver_type_check check (delivery_driver_type in ('platform','store','global'));
alter table public.orders drop constraint if exists orders_single_driver_type_check;
alter table public.orders add constraint orders_single_driver_type_check check (
  (delivery_driver_type='global' and driver_id is null and store_driver_id is null)
  or (delivery_driver_type='platform' and store_driver_id is null)
  or (delivery_driver_type='store' and driver_id is null)
);
alter table public.orders drop constraint if exists orders_fulfillment_delivery_mode_check;
alter table public.orders add constraint orders_fulfillment_delivery_mode_check check (
  (fulfillment_type='global' and delivery_driver_type='global')
  or (fulfillment_type='local' and delivery_driver_type in ('platform','store'))
);
create index if not exists orders_global_status_created_idx
  on public.orders(status,created_at desc) where fulfillment_type='global';

create table if not exists public.global_dropship_providers (
  id text primary key check (id in ('aliexpress','alibaba','dsers')),
  display_name text not null,
  integration_status text not null default 'awaiting_access'
    check (integration_status in ('awaiting_access','credentials_saved','connected','error','unsupported')),
  capabilities jsonb not null default '{}'::jsonb,
  public_status_message text not null default '',
  last_verified_at timestamptz,
  last_error_code text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.global_dropship_providers(id,display_name,integration_status,capabilities,public_status_message) values
  ('aliexpress','AliExpress','unsupported','{}'::jsonb,'واجهة Dropshipping السابقة مهجورة؛ يلزم اعتماد واجهة رسمية بديلة.'),
  ('alibaba','Alibaba','awaiting_access','{}'::jsonb,'بانتظار اعتماد التطبيق وصلاحيات واجهة التوريد الرسمية.'),
  ('dsers','DSers','awaiting_access','{}'::jsonb,'بانتظار اعتماد Channel App أو Supplier App وبيانات الوصول.')
on conflict(id) do nothing;

create table if not exists public.global_provider_credentials (
  provider_id text primary key references public.global_dropship_providers(id) on delete cascade,
  ciphertext text not null,
  key_version text not null default 'v1',
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now()
);
alter table public.global_provider_credentials enable row level security;
revoke all on public.global_provider_credentials from anon,authenticated;

create table if not exists public.global_dropship_suppliers (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id),
  external_supplier_id text,
  display_name text not null check (char_length(btrim(display_name)) between 2 and 160),
  public_profile_url text,
  source_country text,
  status text not null default 'active' check (status in ('active','paused','blocked')),
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider_id,external_supplier_id)
);
create index if not exists global_dropship_suppliers_status_idx on public.global_dropship_suppliers(provider_id,status,display_name);

create or replace function public.create_global_dropship_supplier(p_provider_id text,p_display_name text,p_external_supplier_id text,p_source_country text,p_public_profile_url text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_name text:=btrim(coalesce(p_display_name,'')); v_external text:=nullif(btrim(coalesce(p_external_supplier_id,'')),''); v_country text:=upper(btrim(coalesce(p_source_country,''))); v_url text:=nullif(btrim(coalesce(p_public_profile_url,'')),'');
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_provider_id is null or p_provider_id not in ('aliexpress','alibaba','dsers') or char_length(v_name) not between 2 and 160
    or (v_external is not null and char_length(v_external)>200) or (v_country<>'' and v_country !~ '^[A-Z]{2}$')
    or (v_url is not null and (v_url !~ '^https://[^[:space:]]{1,500}$' or v_url ~* '^https://[^/]*@')) then
    raise exception 'Global supplier input is invalid' using errcode='22023';
  end if;
  insert into public.global_dropship_suppliers(provider_id,external_supplier_id,display_name,public_profile_url,source_country,created_by)
    values(p_provider_id,v_external,v_name,v_url,nullif(v_country,''),v_actor) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_supplier_created','global_dropship_supplier',v_id,jsonb_build_object('provider_id',p_provider_id,'source_country',nullif(v_country,''),'external_supplier_id_present',v_external is not null));
  return v_id;
end;
$$;
revoke all on function public.create_global_dropship_supplier(text,text,text,text,text) from public,anon;
grant execute on function public.create_global_dropship_supplier(text,text,text,text,text) to authenticated;

create or replace function public.set_global_dropship_supplier_status(p_supplier_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_previous text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_supplier_id is null or p_status not in ('active','paused','blocked') then raise exception 'Supplier status is invalid' using errcode='22023'; end if;
  select status into v_previous from public.global_dropship_suppliers where id=p_supplier_id for update;
  if not found then raise exception 'Global supplier was not found' using errcode='P0002'; end if;
  update public.global_dropship_suppliers set status=p_status,updated_at=now() where id=p_supplier_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_supplier_status_changed','global_dropship_supplier',p_supplier_id,jsonb_build_object('from',v_previous,'to',p_status));
  return true;
end;
$$;
revoke all on function public.set_global_dropship_supplier_status(uuid,text) from public,anon;
grant execute on function public.set_global_dropship_supplier_status(uuid,text) to authenticated;

create table if not exists public.global_product_sources (
  product_id uuid primary key references public.products(id) on delete cascade,
  provider_id text not null references public.global_dropship_providers(id),
  supplier_id uuid not null references public.global_dropship_suppliers(id) on delete restrict,
  external_product_id text not null,
  source_url text,
  source_status text not null default 'review' check (source_status in ('draft','review','published','paused','archived')),
  original_name jsonb not null default '{}'::jsonb,
  original_description jsonb not null default '{}'::jsonb,
  original_payload jsonb not null default '{}'::jsonb,
  supplier_currency text not null check (supplier_currency ~ '^[A-Z]{3}$'),
  supplier_cost numeric(14,4) not null check (supplier_cost>=0),
  international_shipping_cost numeric(14,4) not null default 0 check (international_shipping_cost>=0),
  fx_rate numeric(18,8) not null check (fx_rate>0),
  known_fees numeric(14,4) not null default 0 check (known_fees>=0),
  margin_percent numeric(8,4) not null default 0 check (margin_percent>=0),
  pricing_rule_snapshot jsonb not null default '{}'::jsonb,
  landed_cost_snapshot numeric(14,2) not null check (landed_cost_snapshot>=0),
  sale_price_snapshot numeric(14,2) not null check (sale_price_snapshot>0),
  allow_loss boolean not null default false,
  source_variants jsonb not null default '[]'::jsonb,
  synced_stock integer not null default 0 check (synced_stock>=0),
  last_synced_at timestamptz,
  approved_by uuid references public.profiles(id) on delete set null,
  approved_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(provider_id,external_product_id),
  check (allow_loss or sale_price_snapshot>=landed_cost_snapshot)
);
create index if not exists global_product_sources_status_idx on public.global_product_sources(source_status,updated_at desc);
create index if not exists global_product_sources_supplier_idx on public.global_product_sources(supplier_id,source_status,updated_at desc);

create table if not exists public.global_price_rules (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('global','provider','supplier','category','product','variant')),
  provider_id text references public.global_dropship_providers(id) on delete cascade,
  supplier_id uuid references public.global_dropship_suppliers(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  method text not null check (method in ('percentage','fixed','minimum_profit','manual')),
  value numeric(14,4) not null default 0 check (value>=0),
  allow_loss boolean not null default false,
  is_active boolean not null default true,
  priority integer not null default 0,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope='global' and provider_id is null and supplier_id is null and category_id is null and product_id is null and variant_id is null)
    or (scope='provider' and provider_id is not null and supplier_id is null and category_id is null and product_id is null and variant_id is null)
    or (scope='supplier' and supplier_id is not null and category_id is null and product_id is null and variant_id is null)
    or (scope='category' and category_id is not null and product_id is null and variant_id is null)
    or (scope='product' and product_id is not null and variant_id is null)
    or (scope='variant' and variant_id is not null))
);
create index if not exists global_price_rules_lookup_idx on public.global_price_rules(scope,is_active,priority desc,created_at desc);

create or replace function public.upsert_global_price_rule(p_scope text,p_provider_id text,p_target_id uuid,p_method text,p_value numeric,p_allow_loss boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_provider text; v_supplier uuid; v_category uuid; v_product uuid; v_variant uuid; v_lock_key text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('commissions.manage')) then
    raise exception 'Commission management permission required' using errcode='42501';
  end if;
  if p_scope is null or p_method is null or p_value is null
    or p_scope not in ('global','provider','supplier','category','product','variant')
    or p_method not in ('percentage','fixed','minimum_profit','manual') or p_value<0 then
    raise exception 'Global pricing rule is invalid' using errcode='22023';
  end if;
  if p_scope='global' and (p_provider_id is not null or p_target_id is not null) then raise exception 'Global rule cannot have a target' using errcode='22023'; end if;
  if p_scope='provider' then
    if p_provider_id not in ('aliexpress','alibaba','dsers') or p_target_id is not null then raise exception 'Provider rule target is invalid' using errcode='22023'; end if;
    v_provider:=p_provider_id;
  elsif p_scope='supplier' then
    if not exists(select 1 from public.global_dropship_suppliers where id=p_target_id) then raise exception 'Global supplier was not found' using errcode='P0002'; end if;
    v_supplier:=p_target_id;
  elsif p_scope='category' then
    if not exists(select 1 from public.categories where id=p_target_id) then raise exception 'Category was not found' using errcode='P0002'; end if;
    v_category:=p_target_id;
  elsif p_scope='product' then
    if not exists(select 1 from public.products where id=p_target_id and catalog_scope='global') then raise exception 'Global product was not found' using errcode='P0002'; end if;
    v_product:=p_target_id;
  elsif p_scope='variant' then
    if not exists(select 1 from public.product_variants pv join public.products p on p.id=pv.product_id where pv.id=p_target_id and p.catalog_scope='global') then raise exception 'Global product option was not found' using errcode='P0002'; end if;
    v_variant:=p_target_id;
  end if;
  v_lock_key:=concat_ws(':',p_scope,coalesce(p_provider_id,''),coalesce(p_target_id::text,''));
  perform pg_advisory_xact_lock(hashtextextended('global-price-rule:'||v_lock_key,0));
  select id into v_id from public.global_price_rules where scope=p_scope and provider_id is not distinct from v_provider
    and supplier_id is not distinct from v_supplier and category_id is not distinct from v_category
    and product_id is not distinct from v_product and variant_id is not distinct from v_variant
    order by priority desc,created_at desc limit 1 for update;
  if v_id is null then
    insert into public.global_price_rules(scope,provider_id,supplier_id,category_id,product_id,variant_id,method,value,allow_loss,created_by)
      values(p_scope,v_provider,v_supplier,v_category,v_product,v_variant,p_method,p_value,coalesce(p_allow_loss,false),v_actor) returning id into v_id;
  else
    update public.global_price_rules set method=p_method,value=p_value,allow_loss=coalesce(p_allow_loss,false),is_active=true,updated_at=now() where id=v_id;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_pricing_rule_saved','global_price_rule',v_id,jsonb_build_object('scope',p_scope,'method',p_method,'value',p_value,'allow_loss',coalesce(p_allow_loss,false)));
  return v_id;
end;
$$;
revoke all on function public.upsert_global_price_rule(text,text,uuid,text,numeric,boolean) from public,anon;
grant execute on function public.upsert_global_price_rule(text,text,uuid,text,numeric,boolean) to authenticated;

create or replace function public.resolve_global_import_price_rule(p_provider_id text,p_supplier_id uuid,p_category_id uuid default null)
returns table(id uuid,scope text,method text,value numeric,allow_loss boolean)
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not public.is_active_account() or not (
    public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage') or public.has_staff_permission('commissions.manage')
  ) then raise exception 'Global catalog pricing access required' using errcode='42501'; end if;
  return query select r.id,r.scope,r.method,r.value,r.allow_loss
    from public.global_price_rules r
    where r.is_active and (
      (r.scope='supplier' and r.supplier_id=p_supplier_id)
      or (r.scope='category' and p_category_id is not null and r.category_id=p_category_id)
      or (r.scope='provider' and r.provider_id=p_provider_id)
      or r.scope='global'
    )
    order by case r.scope when 'supplier' then 4 when 'category' then 3 when 'provider' then 2 else 1 end desc,
      r.priority desc,r.created_at desc
    limit 1;
end;
$$;
revoke all on function public.resolve_global_import_price_rule(text,uuid,uuid) from public,anon;
grant execute on function public.resolve_global_import_price_rule(text,uuid,uuid) to authenticated;

create table if not exists public.global_background_jobs (
  id uuid primary key default gen_random_uuid(),
  job_type text not null check (job_type in ('provider_sync','stock_sync','price_sync','purchase_retry','tracking_sync')),
  provider_id text references public.global_dropship_providers(id),
  payload jsonb not null default '{}'::jsonb,
  idempotency_key text not null unique,
  status text not null default 'queued' check (status in ('queued','running','retry','completed','blocked','dead')),
  attempts integer not null default 0 check (attempts>=0),
  max_attempts integer not null default 8 check (max_attempts between 1 and 20),
  run_after timestamptz not null default now(),
  locked_at timestamptz,
  locked_by text,
  last_error_code text,
  last_error_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists global_background_jobs_ready_idx on public.global_background_jobs(run_after,created_at) where status in ('queued','retry');

create or replace function public.enqueue_global_dropshipping_job(p_job_type text,p_provider_id text,p_payload jsonb,p_idempotency_key text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_existing public.global_background_jobs%rowtype;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_job_type is null or p_provider_id is null or p_idempotency_key is null
    or p_job_type not in ('provider_sync','stock_sync','price_sync','purchase_retry','tracking_sync')
    or p_provider_id not in ('aliexpress','alibaba','dsers') or jsonb_typeof(coalesce(p_payload,'{}'::jsonb))<>'object'
    or octet_length(coalesce(p_payload,'{}'::jsonb)::text)>16000 or length(coalesce(p_idempotency_key,''))<8 or length(p_idempotency_key)>160
    or coalesce(p_payload,'{}'::jsonb)::text ~* '"(access[_-]?token|client[_-]?secret|password|api[_-]?key)"[[:space:]]*:' then
    raise exception 'Background job input is invalid or contains a secret' using errcode='22023';
  end if;
  insert into public.global_background_jobs(job_type,provider_id,payload,idempotency_key)
    values(p_job_type,p_provider_id,coalesce(p_payload,'{}'::jsonb),p_idempotency_key)
    on conflict(idempotency_key) do nothing returning id into v_id;
  if v_id is null then
    select * into v_existing from public.global_background_jobs where idempotency_key=p_idempotency_key;
    if not found or v_existing.job_type<>p_job_type or v_existing.provider_id<>p_provider_id or v_existing.payload<>coalesce(p_payload,'{}'::jsonb) then
      raise exception 'Background job idempotency key was reused with different input' using errcode='22023';
    end if;
    return v_existing.id;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_background_job_enqueued','global_background_job',v_id,jsonb_build_object('job_type',p_job_type,'provider_id',p_provider_id));
  return v_id;
end;
$$;
revoke all on function public.enqueue_global_dropshipping_job(text,text,jsonb,text) from public,anon;
grant execute on function public.enqueue_global_dropshipping_job(text,text,jsonb,text) to authenticated;

create or replace function public.claim_global_dropshipping_jobs(p_limit integer,p_worker text)
returns table(id uuid,job_type text,provider_id text,payload jsonb,attempts integer,max_attempts integer)
language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  if p_limit is null or p_worker is null or p_limit<1 or p_limit>100 or length(p_worker)<3 then raise exception 'Invalid worker claim' using errcode='22023'; end if;
  update public.global_background_jobs set status='dead',locked_at=null,locked_by=null,last_error_code='worker_lease_expired_attempt_limit',last_error_at=now(),updated_at=now()
    where status='running' and locked_at<now()-interval '10 minutes' and attempts>=max_attempts;
  return query with next_jobs as (
    select j.id from public.global_background_jobs j where
      ((j.status in ('queued','retry') and j.run_after<=now())
        or (j.status='running' and j.locked_at<now()-interval '10 minutes'))
      and j.attempts<j.max_attempts order by j.run_after,j.created_at limit p_limit for update skip locked
  ) update public.global_background_jobs j set status='running',attempts=j.attempts+1,locked_at=now(),locked_by=left(p_worker,100),updated_at=now()
    from next_jobs n where j.id=n.id returning j.id,j.job_type,j.provider_id,j.payload,j.attempts,j.max_attempts;
end;
$$;
revoke all on function public.claim_global_dropshipping_jobs(integer,text) from public,anon,authenticated;
grant execute on function public.claim_global_dropshipping_jobs(integer,text) to service_role;

create or replace function public.finish_global_dropshipping_job(p_job_id uuid,p_worker text,p_status text,p_error_code text,p_retry_seconds integer)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_job public.global_background_jobs%rowtype; v_status text;
begin
  if coalesce(auth.role(),'')<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  if p_job_id is null or p_worker is null or p_status is null or p_status not in ('completed','blocked','retry','dead') or p_retry_seconds is null or p_retry_seconds<1 or p_retry_seconds>86400 then raise exception 'Invalid job result' using errcode='22023'; end if;
  select * into v_job from public.global_background_jobs where global_background_jobs.id=p_job_id and status='running' and locked_by=p_worker for update;
  if not found then return false; end if;
  v_status:=case when p_status='retry' and v_job.attempts>=v_job.max_attempts then 'dead' else p_status end;
  update public.global_background_jobs set status=v_status,run_after=case when v_status='retry' then now()+make_interval(secs=>p_retry_seconds) else run_after end,
    locked_at=null,locked_by=null,last_error_code=case when v_status in ('blocked','dead','retry') then left(coalesce(p_error_code,'unknown'),120) else null end,
    last_error_at=case when v_status in ('blocked','dead','retry') then now() else last_error_at end,updated_at=now()
    where global_background_jobs.id=p_job_id;
  return true;
end;
$$;
revoke all on function public.finish_global_dropshipping_job(uuid,text,text,text,integer) from public,anon,authenticated;
grant execute on function public.finish_global_dropshipping_job(uuid,text,text,text,integer) to service_role;

create or replace function public.retry_global_dropshipping_job(p_job_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_job public.global_background_jobs%rowtype;
begin
  if auth.uid() is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  select * into v_job from public.global_background_jobs where id=p_job_id for update;
  if not found then raise exception 'Background job not found' using errcode='P0002'; end if;
  if v_job.status not in ('blocked','dead','retry') then raise exception 'Job is not retryable' using errcode='23514'; end if;
  if v_job.status='blocked' and v_job.last_error_code in ('provider_capability_not_approved','provider_adapter_not_implemented') then
    raise exception 'Provider API capability is not available for this project' using errcode='23514';
  end if;
  if v_job.attempts>=v_job.max_attempts then raise exception 'Job retry limit has been reached' using errcode='23514'; end if;
  update public.global_background_jobs set status='retry',run_after=now(),updated_at=now(),last_error_code=null where id=p_job_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'global_background_job_retry_requested','global_background_job',p_job_id,jsonb_build_object('attempts',v_job.attempts,'provider_id',v_job.provider_id));
  return true;
end;
$$;
revoke all on function public.retry_global_dropshipping_job(uuid) from public,anon;
grant execute on function public.retry_global_dropshipping_job(uuid) to authenticated;

create table if not exists public.global_import_jobs (
  id uuid primary key default gen_random_uuid(),
  provider_id text not null references public.global_dropship_providers(id),
  supplier_id uuid references public.global_dropship_suppliers(id) on delete set null,
  source_type text not null check (source_type in ('official_api','approved_export','manual')),
  status text not null default 'queued' check (status in ('queued','running','completed','partial','failed','blocked')),
  idempotency_key text not null,
  input_count integer not null default 0,
  imported_count integer not null default 0,
  duplicate_count integer not null default 0,
  error_count integer not null default 0,
  error_summary jsonb not null default '[]'::jsonb,
  requested_by uuid references public.profiles(id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  unique(provider_id,idempotency_key)
);
create index if not exists global_import_jobs_recent_idx on public.global_import_jobs(created_at desc,status);

create table if not exists public.global_fulfillments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  supplier_id uuid not null references public.global_dropship_suppliers(id) on delete restrict,
  provider_id text not null references public.global_dropship_providers(id),
  status text not null default 'awaiting_purchase'
    check (status in ('awaiting_purchase','purchase_approved','purchased','processing','shipped','in_transit','delivered','cancelled','return_requested','returned','failed')),
  idempotency_key text not null unique,
  items_snapshot jsonb not null,
  product_cost_snapshot numeric(14,2) not null check (product_cost_snapshot>=0),
  shipping_cost_snapshot numeric(14,2) not null check (shipping_cost_snapshot>=0),
  currency_snapshot text not null check (currency_snapshot ~ '^[A-Z]{3}$'),
  fx_rate_snapshot numeric(18,8) not null check (fx_rate_snapshot>0),
  expected_delivery_from date,
  expected_delivery_to date,
  external_purchase_reference text,
  tracking_number text,
  tracking_url text,
  purchase_approved_by uuid references public.profiles(id) on delete set null,
  purchase_approved_at timestamptz,
  purchased_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists global_fulfillments_status_recent_idx on public.global_fulfillments(status,created_at desc);
create index if not exists global_fulfillments_order_idx on public.global_fulfillments(order_id,created_at);

create table if not exists public.global_shipment_events (
  id uuid primary key default gen_random_uuid(),
  fulfillment_id uuid not null references public.global_fulfillments(id) on delete cascade,
  event_key text not null,
  status text not null,
  description text not null default '',
  location jsonb not null default '{}'::jsonb,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  source text not null check (source in ('manual','provider_api','carrier_api')),
  unique(fulfillment_id,event_key)
);
create index if not exists global_shipment_events_timeline_idx on public.global_shipment_events(fulfillment_id,occurred_at);

create table if not exists public.global_financial_entries (
  id uuid primary key default gen_random_uuid(),
  fulfillment_id uuid not null references public.global_fulfillments(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  entry_type text not null check (entry_type in ('supplier_cost','international_shipping','actual_fee','refund','reversal')),
  entry_state text not null default 'actual' check (entry_state in ('expected','actual','reconciled','reversed')),
  amount numeric(14,2) not null,
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  base_amount numeric(14,2) not null,
  fx_rate numeric(18,8) not null check (fx_rate>0),
  reference text,
  notes text not null default '',
  idempotency_key text not null unique,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.global_dropship_providers enable row level security;
alter table public.global_dropship_suppliers enable row level security;
alter table public.global_product_sources enable row level security;
alter table public.global_price_rules enable row level security;
alter table public.global_import_jobs enable row level security;
alter table public.global_fulfillments enable row level security;
alter table public.global_shipment_events enable row level security;
alter table public.global_financial_entries enable row level security;
alter table public.global_background_jobs enable row level security;

drop policy if exists global_providers_admin_read on public.global_dropship_providers;
create policy global_providers_admin_read on public.global_dropship_providers for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('system.manage') or public.has_staff_permission('catalog.manage')));
drop policy if exists global_suppliers_admin on public.global_dropship_suppliers;
create policy global_suppliers_admin on public.global_dropship_suppliers for all to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage')))
  with check (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage')));
drop policy if exists global_sources_admin on public.global_product_sources;
create policy global_sources_admin on public.global_product_sources for all to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage')))
  with check (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage')));
drop policy if exists global_price_rules_admin on public.global_price_rules;
create policy global_price_rules_admin on public.global_price_rules for all to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('commissions.manage')))
  with check (public.is_active_account() and (public.is_admin() or public.has_staff_permission('commissions.manage')));
drop policy if exists global_import_jobs_admin on public.global_import_jobs;
create policy global_import_jobs_admin on public.global_import_jobs for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage')));
drop policy if exists global_fulfillments_admin on public.global_fulfillments;
create policy global_fulfillments_admin on public.global_fulfillments for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage')));
drop policy if exists global_shipment_events_admin on public.global_shipment_events;
create policy global_shipment_events_admin on public.global_shipment_events for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage')));
drop policy if exists global_financial_entries_admin on public.global_financial_entries;
create policy global_financial_entries_admin on public.global_financial_entries for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('payments.manage')));
revoke all on public.global_background_jobs from anon,authenticated;
drop policy if exists global_background_jobs_admin_read on public.global_background_jobs;
create policy global_background_jobs_admin_read on public.global_background_jobs for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('system.manage')));
grant select on public.global_background_jobs to authenticated;
grant all on public.global_background_jobs to service_role;
grant select on public.global_dropship_providers,public.global_dropship_suppliers,public.global_product_sources,
  public.global_price_rules,public.global_import_jobs,public.global_fulfillments,public.global_shipment_events,
  public.global_financial_entries to authenticated;
revoke insert,update,delete on public.global_dropship_suppliers,public.global_price_rules,public.global_product_sources from authenticated;

create or replace function public.is_global_product_public(p_product_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(
    select 1 from public.global_product_sources s
    join public.global_dropship_suppliers supplier on supplier.id=s.supplier_id
    where s.product_id=p_product_id and s.source_status='published' and supplier.status='active'
  );
$$;
revoke all on function public.is_global_product_public(uuid) from public;
grant execute on function public.is_global_product_public(uuid) to anon,authenticated;

create or replace view public.product_variants_public with (security_barrier=true) as
  select pv.id,pv.product_id,pv.name,pv.price_delta,
    (pv.is_available and (p.catalog_scope<>'global' or pv.stock_quantity>0)) as is_available,pv.is_default,pv.sort_order
  from public.product_variants pv
  join public.products p on p.id=pv.product_id
  where p.admin_deleted_at is null and p.is_available and (
    (p.catalog_scope='local' and exists(select 1 from public.vendors v where v.id=p.vendor_id and v.status='approved'))
    or (p.catalog_scope='global' and public.is_global_product_public(p.id))
  );
revoke all on public.product_variants_public from public,anon,authenticated;
grant select on public.product_variants_public to anon,authenticated;

drop policy if exists product_variants_published_select on public.product_variants;
create policy product_variants_published_select on public.product_variants for select to anon,authenticated
  using (exists(select 1 from public.products p join public.vendors v on v.id=p.vendor_id
    where p.id=product_variants.product_id and p.catalog_scope='local' and p.is_available and v.status='approved')
    or exists(select 1 from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      where ci.product_id=product_variants.product_id and c.user_id=auth.uid() and p.catalog_scope='local'));

-- Public catalog access is scoped to approved stores or published global items.
drop policy if exists products_read_available on public.products;
create policy products_read_available on public.products for select to anon,authenticated using (
  (catalog_scope='local' and admin_deleted_at is null and is_available and exists(select 1 from public.vendors v where v.id=products.vendor_id and v.status='approved'))
  or (catalog_scope='global' and admin_deleted_at is null and is_available and public.is_global_product_public(products.id))
  or public.is_admin() or public.owns_vendor(vendor_id)
);

create or replace function public.save_global_provider_credential(p_provider_id text,p_ciphertext text)
returns text language plpgsql security definer set search_path='' as $$
declare v_cipher bytea;
begin
  if not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('system.manage')) then
    raise exception 'System management permission required' using errcode='42501';
  end if;
  if p_provider_id is null or p_provider_id not in ('aliexpress','alibaba','dsers') or p_ciphertext is null or length(p_ciphertext)<40 or length(p_ciphertext)>12000
    or p_ciphertext !~ '^[A-Za-z0-9+/]+={0,2}$' then
    raise exception 'Provider credential payload is invalid' using errcode='22023';
  end if;
  v_cipher:=decode(p_ciphertext,'base64');
  if octet_length(v_cipher)<30 or substring(v_cipher from 1 for 1)<>decode('01','hex') then
    raise exception 'Provider credential must use the encrypted vault format' using errcode='22023';
  end if;
  if p_provider_id='aliexpress' then
    update public.global_dropship_providers set integration_status='unsupported',updated_at=now()
      where id=p_provider_id;
  else
    insert into public.global_provider_credentials(provider_id,ciphertext,updated_by)
      values(p_provider_id,v_cipher,auth.uid())
      on conflict(provider_id) do update set ciphertext=excluded.ciphertext,updated_by=excluded.updated_by,updated_at=now();
    update public.global_dropship_providers set integration_status='credentials_saved',updated_at=now()
      where id=p_provider_id and integration_status<>'connected';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(auth.uid(),'global_provider_credentials_saved','global_dropship_provider',jsonb_build_object('provider_id',p_provider_id,'secret_value_logged',false));
  return (select integration_status from public.global_dropship_providers where id=p_provider_id);
end;
$$;
revoke all on function public.save_global_provider_credential(text,text) from public,anon;
grant execute on function public.save_global_provider_credential(text,text) to authenticated;

create or replace function public.create_global_catalog_product(p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_provider text:=p_input->>'provider_id';
  v_supplier uuid:=(p_input->>'supplier_id')::uuid;
  v_external_id text:=nullif(btrim(p_input->>'external_product_id'),'');
  v_name jsonb:=p_input->'name';
  v_description jsonb:=coalesce(p_input->'description','{}'::jsonb);
  v_images jsonb:=coalesce(p_input->'images','[]'::jsonb);
  v_category uuid:=nullif(p_input->>'category_id','')::uuid;
  v_cost numeric(14,4):=(p_input->>'supplier_cost')::numeric;
  v_shipping numeric(14,4):=coalesce(nullif(p_input->>'international_shipping_cost','')::numeric,0);
  v_fx numeric(18,8):=(p_input->>'fx_rate')::numeric;
  v_fees numeric(14,4):=coalesce(nullif(p_input->>'known_fees','')::numeric,0);
  v_margin numeric(8,4):=coalesce(nullif(p_input->>'margin_percent','')::numeric,0);
  v_allow_loss boolean:=coalesce((p_input->>'allow_loss')::boolean,false);
  v_loss_note text:=left(btrim(coalesce(p_input->>'loss_approval_note','')),500);
  v_landed numeric(14,2);
  v_sale numeric(14,2):=(p_input->>'sale_price')::numeric;
  v_stock integer:=coalesce(nullif(p_input->>'stock_quantity','')::integer,0);
  v_eta_min integer:=(p_input->>'eta_days_min')::integer;
  v_eta_max integer:=(p_input->>'eta_days_max')::integer;
  v_currency text:=upper(p_input->>'supplier_currency');
  v_original_payload jsonb:=coalesce(p_input->'original_payload','{}'::jsonb);
  v_slug text;
  v_product uuid;
  v_variant jsonb;
  v_variant_price numeric(14,2);
  v_variant_landed numeric(14,2);
  v_variant_delta numeric(12,2);
  v_variant_index integer:=0;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if v_provider is null or v_provider not in ('aliexpress','alibaba','dsers') or v_supplier is null or v_external_id is null or length(v_external_id)>200
     or jsonb_typeof(v_name)<>'object' or length(coalesce(v_name->>'ar',''))<2 or jsonb_typeof(v_images)<>'array'
     or v_cost is null or v_shipping is null or v_fx is null or v_fees is null or v_margin is null or v_stock is null or v_eta_min is null or v_eta_max is null or v_currency is null or v_sale is null
     or v_cost<0 or v_shipping<0 or v_fx<=0 or v_fees<0 or v_margin<0
     or v_stock<0 or v_eta_min<0 or v_eta_max<v_eta_min or v_currency !~ '^[A-Z]{3}$' or v_sale<=0 then
    raise exception 'Global product input is invalid' using errcode='22023';
  end if;
  if jsonb_array_length(v_images)>12 or exists(
    select 1 from jsonb_array_elements(v_images) image(value)
    where jsonb_typeof(image.value)<>'string' or (image.value#>>'{}') !~ '^https://[a-z0-9-]+[.]supabase[.]co/storage/v1/object/public/product-media/'
  ) then raise exception 'Global product images must be public product-media URLs' using errcode='22023'; end if;
  if jsonb_typeof(v_original_payload)<>'object' or octet_length(v_original_payload::text)>16000
    or v_original_payload::text ~* '"(access[_-]?token|refresh[_-]?token|client[_-]?secret|password|api[_-]?key)"[[:space:]]*:' then
    raise exception 'Original source payload is invalid or contains credentials' using errcode='22023';
  end if;
  if v_allow_loss and char_length(v_loss_note)<5 then raise exception 'An explicit loss approval note is required' using errcode='23514'; end if;
  if nullif(p_input->>'source_url','') is not null and (p_input->>'source_url' !~ '^https://[^[:space:]]{1,1200}$' or p_input->>'source_url' ~* '^https://[^/]*@') then
    raise exception 'Source URL must be a safe HTTPS URL' using errcode='22023';
  end if;
  if v_category is not null and not exists(select 1 from public.categories where id=v_category and is_active) then raise exception 'Global category is inactive or missing' using errcode='23514'; end if;
  if not exists(select 1 from public.global_dropship_suppliers s where s.id=v_supplier and s.provider_id=v_provider and s.status='active') then
    raise exception 'Supplier is not active for this provider' using errcode='23514';
  end if;
  if exists(select 1 from public.global_product_sources s where s.provider_id=v_provider and s.external_product_id=v_external_id) then
    raise exception 'This provider product was already imported' using errcode='23505';
  end if;
  v_landed:=round((v_cost+v_shipping)*v_fx+v_fees,2);
  if v_sale<v_landed and not v_allow_loss then raise exception 'Sale price is below landed cost' using errcode='23514'; end if;
  v_slug:=left(regexp_replace(coalesce(v_name->>'en',v_name->>'ar','global-product'),'[^[:alnum:]]+','-','g'),70)||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,10);
  insert into public.products(vendor_id,category_id,name,description,images,sku,price,tax_rate,stock_quantity,is_available,slug,catalog_scope,global_eta_days_min,global_eta_days_max,global_return_policy)
    values(null,v_category,v_name,v_description,v_images,'GLOBAL-'||upper(substr(md5(v_provider||':'||v_external_id),1,20)),v_sale,0,v_stock,false,v_slug,'global',v_eta_min,v_eta_max,coalesce(p_input->'return_policy','{}'::jsonb))
    returning id into v_product;
  insert into public.global_product_sources(product_id,provider_id,supplier_id,external_product_id,source_url,original_name,original_description,original_payload,
    supplier_currency,supplier_cost,international_shipping_cost,fx_rate,known_fees,margin_percent,pricing_rule_snapshot,landed_cost_snapshot,sale_price_snapshot,allow_loss,
    source_variants,synced_stock,created_by)
    values(v_product,v_provider,v_supplier,v_external_id,nullif(p_input->>'source_url',''),coalesce(p_input->'original_name',v_name),
      coalesce(p_input->'original_description',v_description),v_original_payload,v_currency,v_cost,v_shipping,v_fx,v_fees,v_margin,
      coalesce(p_input->'pricing_rule_snapshot','{}'::jsonb)||jsonb_build_object('loss_approval_note',case when v_allow_loss then v_loss_note else null end),v_landed,v_sale,v_allow_loss,
      coalesce(p_input->'variants','[]'::jsonb),v_stock,v_actor);
  for v_variant in select value from jsonb_array_elements(coalesce(p_input->'variants','[]'::jsonb)) loop
    v_variant_index:=v_variant_index+1;
    if jsonb_typeof(v_variant->'name')<>'object' or length(coalesce(v_variant->'name'->>'ar',''))<1 then
      raise exception 'Global variant name is invalid' using errcode='22023';
    end if;
    v_variant_price:=coalesce(nullif(v_variant->>'sale_price','')::numeric,v_sale);
    v_variant_landed:=coalesce(nullif(v_variant->'source_cost_snapshot'->>'landed_cost','')::numeric,v_landed);
    if v_variant_price<=0 or v_variant_landed<0
      or coalesce(nullif(v_variant->'source_cost_snapshot'->>'supplier_cost','')::numeric,-1)<0
      or coalesce(nullif(v_variant->'source_cost_snapshot'->>'shipping','')::numeric,-1)<0
      or coalesce(nullif(v_variant->'source_cost_snapshot'->>'fx_rate','')::numeric,0)<=0
      or (v_variant_price<v_variant_landed and not v_allow_loss) then raise exception 'Global variant price or source cost is invalid' using errcode='23514'; end if;
    v_variant_delta:=round(v_variant_price-v_sale,2);
    insert into public.product_variants(product_id,name,sku,price_delta,stock_quantity,is_available,is_default,sort_order)
      values(v_product,v_variant->'name',nullif(v_variant->>'sku',''),v_variant_delta,greatest(0,coalesce(nullif(v_variant->>'stock_quantity','')::integer,v_stock)),
        coalesce((v_variant->>'is_available')::boolean,true),v_variant_index=1,v_variant_index-1);
  end loop;
  insert into public.global_import_jobs(provider_id,supplier_id,source_type,status,idempotency_key,input_count,imported_count,requested_by,completed_at)
    values(v_provider,v_supplier,'manual','completed','manual:'||v_product::text,1,1,v_actor,now());
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_imported','product',v_product,jsonb_build_object('provider_id',v_provider,'supplier_id',v_supplier,'external_product_id',v_external_id,'source_type','manual','loss_approved',v_allow_loss,'loss_approval_note',case when v_allow_loss then v_loss_note else null end));
  return v_product;
end;
$$;
revoke all on function public.create_global_catalog_product(jsonb) from public,anon;
grant execute on function public.create_global_catalog_product(jsonb) to authenticated;

create or replace function public.set_global_product_status(p_product_id uuid,p_status text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_source public.global_product_sources%rowtype; v_actor uuid:=auth.uid();
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_product_id is null or p_status is null or p_status not in ('review','published','paused','archived') then raise exception 'Invalid global product status' using errcode='22023'; end if;
  select * into v_source from public.global_product_sources where product_id=p_product_id for update;
  if not found then raise exception 'Global product not found' using errcode='P0002'; end if;
  if p_status='published' and not exists(
    select 1 from public.products p join public.global_dropship_suppliers s on s.id=v_source.supplier_id
    where p.id=p_product_id and p.catalog_scope='global' and p.admin_deleted_at is null and p.stock_quantity>0 and s.status='active'
      and (not exists(select 1 from public.product_variants pv where pv.product_id=p.id)
        or exists(select 1 from public.product_variants pv where pv.product_id=p.id and pv.is_available and pv.stock_quantity>0))
  ) then
    raise exception 'A global product needs active supplier and available stock before publishing' using errcode='23514';
  end if;
  update public.global_product_sources set source_status=p_status,approved_by=case when p_status='published' then v_actor else approved_by end,
    approved_at=case when p_status='published' then now() else approved_at end,updated_at=now() where product_id=p_product_id;
  update public.products set is_available=(p_status='published'),updated_at=now() where id=p_product_id and catalog_scope='global';
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_status_changed','product',p_product_id,jsonb_build_object('from',v_source.source_status,'to',p_status));
  return true;
end;
$$;
revoke all on function public.set_global_product_status(uuid,text) from public,anon;
grant execute on function public.set_global_product_status(uuid,text) to authenticated;

create or replace function public.guard_global_order_cancellation()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_fulfillment_status text;
begin
  if old.status is distinct from new.status and new.status='cancelled' and old.fulfillment_type='global' then
    select status into v_fulfillment_status from public.global_fulfillments where order_id=old.id for update;
    if not found then raise exception 'Global supplier fulfillment record is missing' using errcode='23514'; end if;
    if v_fulfillment_status<>'awaiting_purchase' then raise exception 'Supplier purchase has already been approved or started' using errcode='23514'; end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_global_order_cancellation() from public,anon,authenticated;
drop trigger if exists orders_global_cancel_guard on public.orders;
create trigger orders_global_cancel_guard before update of status on public.orders for each row execute function public.guard_global_order_cancellation();

create or replace function public.cleanup_cancelled_global_order()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_fulfillment_id uuid;
begin
  if old.status is distinct from new.status and new.status='cancelled' and old.fulfillment_type='global' then
    update public.product_variants pv set stock_quantity=pv.stock_quantity+items.quantity
      from (select variant_id,sum(quantity)::integer as quantity from public.order_items where order_id=new.id and variant_id is not null group by variant_id) items
      where pv.id=items.variant_id;
    update public.global_financial_entries set entry_state='reversed' where order_id=new.id and entry_state='expected';
    update public.global_fulfillments set status='cancelled',updated_at=now() where order_id=new.id and status='awaiting_purchase'
      returning id into v_fulfillment_id;
    update public.parent_orders po set subtotal=greatest(0,po.subtotal-old.subtotal),tax_amount=greatest(0,po.tax_amount-old.tax_amount),
      delivery_fee=greatest(0,po.delivery_fee-old.delivery_fee),discount_amount=greatest(0,po.discount_amount-old.discount_amount),
      total_amount=greatest(0,po.total_amount-old.total_amount),
      status=case when not exists(select 1 from public.orders sibling where sibling.parent_order_id=po.id and sibling.status<>'cancelled') then 'cancelled' else po.status end
      where po.id=new.parent_order_id;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'global_supplier_order_cancelled','global_fulfillment',v_fulfillment_id,jsonb_build_object('order_id',new.id,'payment_status',new.payment_status,'customer_refund_required',new.payment_status='paid'));
  end if;
  return new;
end;
$$;
revoke all on function public.cleanup_cancelled_global_order() from public,anon,authenticated;
drop trigger if exists orders_global_cancel_cleanup on public.orders;
create trigger orders_global_cancel_cleanup after update of status on public.orders for each row execute function public.cleanup_cancelled_global_order();

create or replace function public.review_global_purchase(p_fulfillment_id uuid,p_approve boolean,p_note text default '')
returns boolean language plpgsql security definer set search_path='' as $$
declare v_f public.global_fulfillments%rowtype; v_order public.orders%rowtype; v_order_id uuid; v_actor uuid:=auth.uid(); v_next text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then
    raise exception 'Order management permission required' using errcode='42501';
  end if;
  select order_id into v_order_id from public.global_fulfillments where id=p_fulfillment_id;
  if not found then raise exception 'Supplier fulfillment not found' using errcode='P0002'; end if;
  select * into v_order from public.orders where id=v_order_id for update;
  if not found or v_order.status in ('cancelled','refunded') then raise exception 'Customer order is already cancelled or refunded' using errcode='23514'; end if;
  select * into v_f from public.global_fulfillments where id=p_fulfillment_id and order_id=v_order_id for update;
  if not found then raise exception 'Supplier fulfillment changed during review' using errcode='23514'; end if;
  if v_f.status<>'awaiting_purchase' then raise exception 'Supplier purchase is not awaiting approval' using errcode='23514'; end if;
  v_next:=case when p_approve then 'purchase_approved' else 'cancelled' end;
  if not p_approve then
    update public.orders set status='cancelled' where id=v_order.id;
  end if;
  update public.global_fulfillments set status=v_next,purchase_approved_by=case when p_approve then v_actor else null end,
    purchase_approved_at=case when p_approve then now() else null end,updated_at=now() where id=v_f.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,case when p_approve then 'global_supplier_purchase_approved' else 'global_supplier_purchase_cancelled' end,'global_fulfillment',v_f.id,
      jsonb_build_object('order_id',v_f.order_id,'supplier_id',v_f.supplier_id,'note',left(coalesce(p_note,''),500),'purchase_automatic',false));
  return true;
end;
$$;
revoke all on function public.review_global_purchase(uuid,boolean,text) from public,anon;
grant execute on function public.review_global_purchase(uuid,boolean,text) to authenticated;

create or replace function public.update_global_fulfillment_tracking(p_fulfillment_id uuid,p_status text,p_tracking_number text,p_tracking_url text,p_event_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_f public.global_fulfillments%rowtype; v_actor uuid:=auth.uid(); v_key text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then
    raise exception 'Order management permission required' using errcode='42501';
  end if;
  if p_status not in ('purchased','processing','shipped','in_transit','delivered','return_requested','returned','failed') then raise exception 'Invalid fulfillment status' using errcode='22023'; end if;
  select * into v_f from public.global_fulfillments where id=p_fulfillment_id for update;
  if not found then raise exception 'Supplier fulfillment not found' using errcode='P0002'; end if;
  if not (
    (v_f.status='purchase_approved' and p_status in ('purchased','failed'))
    or (v_f.status='purchased' and p_status in ('processing','shipped','failed'))
    or (v_f.status='processing' and p_status in ('shipped','failed'))
    or (v_f.status='shipped' and p_status in ('in_transit','delivered','return_requested','failed'))
    or (v_f.status='in_transit' and p_status in ('delivered','return_requested','failed'))
    or (v_f.status='delivered' and p_status='return_requested')
    or (v_f.status='return_requested' and p_status in ('returned','failed'))
  ) then raise exception 'Fulfillment status transition is not allowed' using errcode='23514'; end if;
  update public.global_fulfillments set status=p_status,tracking_number=nullif(left(btrim(coalesce(p_tracking_number,'')),180),''),
    tracking_url=case when p_tracking_url ~ '^https://[^[:space:]]{1,1500}$' then p_tracking_url else tracking_url end,
    purchased_at=case when p_status='purchased' then coalesce(purchased_at,now()) else purchased_at end,
    delivered_at=case when p_status='delivered' then now() else delivered_at end,updated_at=now() where id=v_f.id;
  v_key:=p_fulfillment_id::text||':'||p_status||':'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS');
  insert into public.global_shipment_events(fulfillment_id,event_key,status,description,occurred_at,source)
    values(v_f.id,v_key,p_status,left(coalesce(p_event_note,''),500),now(),'manual') on conflict do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_fulfillment_tracking_updated','global_fulfillment',v_f.id,jsonb_build_object('status',p_status,'tracking_number_changed',p_tracking_number is not null and p_tracking_number<>''));
  return true;
end;
$$;
revoke all on function public.update_global_fulfillment_tracking(uuid,text,text,text,text) from public,anon;
grant execute on function public.update_global_fulfillment_tracking(uuid,text,text,text,text) to authenticated;

create or replace function public.record_global_financial_entry(p_fulfillment_id uuid,p_entry_type text,p_amount numeric,p_currency text,p_fx_rate numeric,p_reference text,p_notes text,p_idempotency_key text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_f public.global_fulfillments%rowtype; v_actor uuid:=auth.uid(); v_id uuid; v_existing public.global_financial_entries%rowtype; v_signed numeric(14,2);
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('payments.manage')) then
    raise exception 'Payment management permission required' using errcode='42501';
  end if;
  if p_entry_type not in ('supplier_cost','international_shipping','actual_fee','refund','reversal') or p_amount<=0 or p_fx_rate<=0
    or p_currency !~ '^[A-Z]{3}$' or length(coalesce(p_idempotency_key,''))<8 or length(p_idempotency_key)>160 then
    raise exception 'Financial entry is invalid' using errcode='22023';
  end if;
  select * into v_f from public.global_fulfillments where id=p_fulfillment_id for update;
  if not found then raise exception 'Supplier fulfillment not found' using errcode='P0002'; end if;
  select * into v_existing from public.global_financial_entries where idempotency_key=p_idempotency_key;
  if found then
    if v_existing.fulfillment_id<>p_fulfillment_id or v_existing.entry_type<>p_entry_type or v_existing.amount<>p_amount or v_existing.currency<>p_currency or v_existing.fx_rate<>p_fx_rate then
      raise exception 'Financial idempotency key reused with different values' using errcode='22023';
    end if;
    return v_existing.id;
  end if;
  v_signed:=case when p_entry_type in ('refund','reversal') then -abs(p_amount) else abs(p_amount) end;
  insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,reference,notes,idempotency_key,actor_id)
    values(p_fulfillment_id,v_f.order_id,p_entry_type,'actual',v_signed,p_currency,round(v_signed*p_fx_rate,2),p_fx_rate,nullif(left(btrim(coalesce(p_reference,'')),160),''),left(coalesce(p_notes,''),500),p_idempotency_key,v_actor)
    returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_financial_entry_recorded','global_financial_entry',v_id,jsonb_build_object('fulfillment_id',p_fulfillment_id,'entry_type',p_entry_type,'currency',p_currency,'amount',v_signed,'reference',nullif(p_reference,'')));
  return v_id;
end;
$$;
revoke all on function public.record_global_financial_entry(uuid,text,numeric,text,numeric,text,text,text) from public,anon;
grant execute on function public.record_global_financial_entry(uuid,text,numeric,text,numeric,text,text,text) to authenticated;

create or replace function public.get_my_global_order_tracking(p_order_id uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_result jsonb;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active authentication required' using errcode='42501'; end if;
  if not exists(select 1 from public.orders o where o.id=p_order_id and o.customer_id=auth.uid() and o.fulfillment_type='global') then
    raise exception 'Global order not found' using errcode='42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
    'status',f.status,'tracking_number',f.tracking_number,'tracking_url',f.tracking_url,
    'expected_delivery_from',f.expected_delivery_from,'expected_delivery_to',f.expected_delivery_to,
    'events',coalesce((select jsonb_agg(jsonb_build_object('status',e.status,'description',e.description,'occurred_at',e.occurred_at) order by e.occurred_at)
      from public.global_shipment_events e where e.fulfillment_id=f.id),'[]'::jsonb)
  ) order by f.created_at),'[]'::jsonb) into v_result
  from public.global_fulfillments f where f.order_id=p_order_id;
  return v_result;
end;
$$;
revoke all on function public.get_my_global_order_tracking(uuid) from public,anon;
grant execute on function public.get_my_global_order_tracking(uuid) to authenticated;

create or replace function public.add_global_product_to_cart(p_product_id uuid,p_variant_id uuid default null,p_quantity integer default 1)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_user uuid:=auth.uid(); v_cart uuid;
begin
  if v_user is null or not public.is_active_account() then raise exception 'Active customer session required' using errcode='42501'; end if;
  if p_quantity<1 or p_quantity>99 then raise exception 'Invalid quantity' using errcode='22023'; end if;
  if not exists(select 1 from public.products p join public.global_product_sources s on s.product_id=p.id
    where p.id=p_product_id and p.catalog_scope='global' and p.admin_deleted_at is null and p.is_available and s.source_status='published') then
    raise exception 'Global product is not available' using errcode='23514';
  end if;
  insert into public.carts(user_id,vendor_id,coupon_id) values(v_user,null,null)
    on conflict(user_id) where vendor_id is null do update set updated_at=now()
    returning id into v_cart;
  insert into public.cart_items(cart_id,product_id,variant_id,quantity,unit_price)
    values(v_cart,p_product_id,p_variant_id,p_quantity,0);
  return v_cart;
end;
$$;
revoke all on function public.add_global_product_to_cart(uuid,uuid,integer) from public,anon;
grant execute on function public.add_global_product_to_cart(uuid,uuid,integer) to authenticated;

-- Reuse the existing local checkout untouched. The wrapper snapshots global
-- lines, lets the local checkout enforce all of its current rules, then adds
-- one independently tracked supplier order per supplier in the same transaction.
alter function public.create_parent_order_with_options_unkeyed(uuid,text,text) rename to create_parent_order_with_options_local;
create or replace function public.create_parent_order_with_options_unkeyed(p_address_id uuid,p_notes text,p_payment_method text)
returns table(parent_order_id uuid,order_number text,total_amount numeric)
language plpgsql security definer set search_path='' as $$
declare
  v_customer uuid:=auth.uid();
  v_global_rows jsonb:='[]'::jsonb;
  v_global_count integer:=0;
  v_local_count integer:=0;
  v_parent_id uuid;
  v_order_number text;
  v_total numeric(12,2):=0;
  v_global_subtotal numeric(12,2):=0;
  v_global_tax numeric(12,2):=0;
  v_global_total numeric(12,2):=0;
  v_payment_enabled boolean:=false;
  v_group record;
  v_money_group record;
  v_line jsonb;
  v_order_id uuid;
  v_fulfillment_id uuid;
  v_supplier_total numeric(12,2);
  v_supplier_tax numeric(12,2);
  v_updated integer;
begin
  if v_customer is null or not public.is_active_account() then raise exception 'Authentication required' using errcode='42501'; end if;
  if p_payment_method not in ('cash','vodafone_cash','instapay') then raise exception 'Unsupported payment method' using errcode='22023'; end if;
  if not exists(select 1 from public.addresses a where a.id=p_address_id and a.user_id=v_customer) then raise exception 'A valid delivery address is required' using errcode='42501'; end if;
  select coalesce((s.value #>> '{}')::boolean,false) into v_payment_enabled from public.app_settings s where s.key='payments.'||p_payment_method||'.enabled';
  if not coalesce(v_payment_enabled,false) then raise exception 'Payment method is disabled'; end if;
  perform c.id from public.carts c where c.user_id=v_customer order by c.id for update;
  perform ci.id from public.cart_items ci join public.carts c on c.id=ci.cart_id where c.user_id=v_customer order by ci.id for update of ci;
  select count(*)::integer into v_global_count from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id where c.user_id=v_customer and p.catalog_scope='global';
  select count(*)::integer into v_local_count from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id where c.user_id=v_customer and p.catalog_scope='local';
  if v_global_count+v_local_count=0 then raise exception 'Your cart is empty'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('item_id',ci.id,'cart_id',ci.cart_id,'product_id',p.id,'variant_id',ci.variant_id,'quantity',ci.quantity,
      'supplier_id',s.supplier_id,'provider_id',s.provider_id,'currency',s.supplier_currency,
      'supplier_cost',coalesce(nullif(variant_source.cost_snapshot->>'supplier_cost','')::numeric,s.supplier_cost),
      'shipping_cost',coalesce(nullif(variant_source.cost_snapshot->>'shipping','')::numeric,s.international_shipping_cost),
      'fx_rate',coalesce(nullif(variant_source.cost_snapshot->>'fx_rate','')::numeric,s.fx_rate),
      'landed_cost',coalesce(nullif(variant_source.cost_snapshot->>'landed_cost','')::numeric,s.landed_cost_snapshot),'sale_snapshot',s.sale_price_snapshot,
      'unit_price',round((case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end
        +coalesce(vr.price_delta,0)),2),'tax_rate',p.tax_rate,'product_name',p.name,'variant_name',vr.name,'eta_min',p.global_eta_days_min,'eta_max',p.global_eta_days_max)), '[]'::jsonb)
    into v_global_rows
  from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
  join public.global_product_sources s on s.product_id=p.id left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id
  left join lateral (
    select source_variant.value->'source_cost_snapshot' as cost_snapshot
    from jsonb_array_elements(s.source_variants) with ordinality as source_variant(value,ordinality)
    where vr.id is not null and source_variant.ordinality=vr.sort_order+1 limit 1
  ) variant_source on true
  where c.user_id=v_customer and p.catalog_scope='global';
  if v_global_count>0 and exists(
    select 1 from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.global_product_sources s on s.product_id=p.id left join public.global_dropship_suppliers sup on sup.id=s.supplier_id
    where c.user_id=v_customer and p.catalog_scope='global'
      and (c.vendor_id is not null or c.coupon_id is not null or p.admin_deleted_at is not null or not p.is_available or p.stock_quantity<ci.quantity or s.source_status<>'published' or sup.status<>'active')
  ) then raise exception 'Global product availability changed'; end if;
  if v_global_count>0 and exists(
    select 1 from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
    left join public.product_variants vr on vr.id=ci.variant_id and vr.product_id=p.id and vr.is_available
    where c.user_id=v_customer and p.catalog_scope='global' and ((ci.variant_id is not null and vr.id is null) or (ci.variant_id is null and exists(select 1 from public.product_variants x where x.product_id=p.id and x.is_available)))
  ) then raise exception 'Select an available global product price option'; end if;
  delete from public.cart_items ci using public.carts c,public.products p where ci.cart_id=c.id and p.id=ci.product_id and c.user_id=v_customer and p.catalog_scope='global';
  if v_local_count>0 then
    select x.parent_order_id,x.order_number,x.total_amount into v_parent_id,v_order_number,v_total
      from public.create_parent_order_with_options_local(p_address_id,p_notes,p_payment_method) x;
  else
    insert into public.parent_orders(customer_id,address_id,payment_method,status,subtotal,tax_amount,delivery_fee,total_amount,discount_amount,notes)
      values(v_customer,p_address_id,p_payment_method::public.payment_method,'pending',0,0,0,0,0,nullif(btrim(p_notes),''))
      returning id,order_number into v_parent_id,v_order_number;
  end if;
  for v_group in select (x.value->>'supplier_id')::uuid as supplier_id,min(x.value->>'provider_id') as provider_id
    from jsonb_array_elements(v_global_rows) x group by (x.value->>'supplier_id')::uuid order by 1 loop
    select round(sum((x.value->>'unit_price')::numeric*(x.value->>'quantity')::integer),2),
      sum(round((x.value->>'unit_price')::numeric*(x.value->>'quantity')::integer*(x.value->>'tax_rate')::numeric/100,2))
      into v_supplier_total,v_supplier_tax from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id;
    insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_driver_type,fulfillment_type)
      values(v_parent_id,v_customer,null,p_address_id,'pending',p_payment_method::public.payment_method,'pending',v_supplier_total,v_supplier_tax,0,0,v_supplier_total+v_supplier_tax,nullif(btrim(p_notes),''),'global','global') returning id into v_order_id;
    for v_line in select value from jsonb_array_elements(v_global_rows) where (value->>'supplier_id')::uuid=v_group.supplier_id loop
      insert into public.order_items(order_id,product_id,variant_id,variant_name,product_name,quantity,unit_price,tax_amount,discount_amount,total_amount,inventory_tracked)
        values(v_order_id,(v_line->>'product_id')::uuid,nullif(v_line->>'variant_id','')::uuid,
          case when v_line->'variant_name'='null'::jsonb then null else coalesce(v_line->'variant_name'->>'ar',v_line->'variant_name'->>'en') end,
          v_line->'product_name',(v_line->>'quantity')::integer,(v_line->>'unit_price')::numeric,
          round((v_line->>'unit_price')::numeric*(v_line->>'quantity')::integer*(v_line->>'tax_rate')::numeric/100,2),0,
          round((v_line->>'unit_price')::numeric*(v_line->>'quantity')::integer*(1+(v_line->>'tax_rate')::numeric/100),2),true);
    end loop;
    insert into public.payments(order_id,method,status,amount,currency) values(v_order_id,p_payment_method::public.payment_method,'pending',v_supplier_total+v_supplier_tax,'EGP');
    insert into public.global_fulfillments(order_id,supplier_id,provider_id,status,idempotency_key,items_snapshot,product_cost_snapshot,shipping_cost_snapshot,currency_snapshot,fx_rate_snapshot,expected_delivery_from,expected_delivery_to)
      select v_order_id,v_group.supplier_id,v_group.provider_id,'awaiting_purchase','global-fulfillment:'||v_order_id::text||':'||v_group.supplier_id::text,
        jsonb_agg(jsonb_build_object('product_id',x.value->>'product_id','variant_id',x.value->>'variant_id','quantity',x.value->>'quantity','sale_unit_price',x.value->>'unit_price','supplier_cost',x.value->>'supplier_cost','international_shipping_cost',x.value->>'shipping_cost','currency',x.value->>'currency','fx_rate',x.value->>'fx_rate','landed_cost',x.value->>'landed_cost','product_name',x.value->'product_name') order by x.value->>'product_id'),
        round(sum((x.value->>'supplier_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),
        round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),
        'EGP',1,
        current_date+min((x.value->>'eta_min')::integer),current_date+max((x.value->>'eta_max')::integer)
      from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id
      returning id into v_fulfillment_id;
    insert into public.notifications(user_id,order_id,title,body,category,recipient_role,required_permission,dedupe_key,data)
      select p.id,v_order_id,jsonb_build_object('ar','طلب توريد عالمي يحتاج مراجعة','en','Global supplier purchase needs review'),
        jsonb_build_object('ar','وصل طلب عالمي جديد ويحتاج اعتماد الشراء اليدوي من لوحة التوريد.','en','A global order is waiting for manual supplier purchase approval.'),
        'admin_system','admin'::public.user_role,'orders.manage','global-purchase-review:'||v_fulfillment_id::text,
        jsonb_build_object('order_id',v_order_id,'fulfillment_id',v_fulfillment_id,'href','/admin/dropshipping/orders')
      from public.profiles p where p.role in ('admin'::public.user_role,'super_admin'::public.user_role) and p.is_active
        and public.has_staff_permission_for_profile(p.id,'orders.manage')
      on conflict(user_id,dedupe_key) where dedupe_key is not null do nothing;
    for v_money_group in select x.value->>'currency' as currency,(x.value->>'fx_rate')::numeric as fx_rate
      from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id
      group by x.value->>'currency',(x.value->>'fx_rate')::numeric order by 1,2 loop
      insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,notes,idempotency_key)
        select v_fulfillment_id,v_order_id,'supplier_cost','expected',sum((x.value->>'supplier_cost')::numeric*(x.value->>'quantity')::integer),
          v_money_group.currency,round(sum((x.value->>'supplier_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),v_money_group.fx_rate,
          'Expected supplier cost snapshot at checkout','expected:supplier:'||v_fulfillment_id::text||':'||md5(v_money_group.currency||':'||v_money_group.fx_rate::text)
        from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id
          and x.value->>'currency'=v_money_group.currency and (x.value->>'fx_rate')::numeric=v_money_group.fx_rate;
      insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,notes,idempotency_key)
        select v_fulfillment_id,v_order_id,'international_shipping','expected',sum((x.value->>'shipping_cost')::numeric*(x.value->>'quantity')::integer),
          v_money_group.currency,round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),v_money_group.fx_rate,
          'Expected international shipping snapshot at checkout','expected:shipping:'||v_fulfillment_id::text||':'||md5(v_money_group.currency||':'||v_money_group.fx_rate::text)
        from jsonb_array_elements(v_global_rows) x where (x.value->>'supplier_id')::uuid=v_group.supplier_id
          and x.value->>'currency'=v_money_group.currency and (x.value->>'fx_rate')::numeric=v_money_group.fx_rate;
    end loop;
    v_global_subtotal:=v_global_subtotal+v_supplier_total;
    v_global_tax:=v_global_tax+v_supplier_tax;
  end loop;
  update public.products p set stock_quantity=p.stock_quantity-g.qty,updated_at=now()
    from (select (x.value->>'product_id')::uuid as product_id,sum((x.value->>'quantity')::integer)::integer as qty from jsonb_array_elements(v_global_rows) x group by 1) g
    where p.id=g.product_id and p.catalog_scope='global' and p.stock_quantity>=g.qty;
  get diagnostics v_updated=row_count;
  if v_updated<>(select count(distinct (x.value->>'product_id')) from jsonb_array_elements(v_global_rows) x) then raise exception 'Global stock changed while placing the order'; end if;
  update public.product_variants pv set stock_quantity=pv.stock_quantity-g.qty
    from (select (x.value->>'variant_id')::uuid as variant_id,sum((x.value->>'quantity')::integer)::integer as qty
      from jsonb_array_elements(v_global_rows) x where x.value->>'variant_id' is not null group by 1) g
    where pv.id=g.variant_id and pv.stock_quantity>=g.qty;
  get diagnostics v_updated=row_count;
  if v_updated<>(select count(distinct (x.value->>'variant_id')) from jsonb_array_elements(v_global_rows) x where x.value->>'variant_id' is not null) then
    raise exception 'Global option stock changed while placing the order';
  end if;
  v_global_total:=v_global_subtotal+v_global_tax;
  if v_local_count>0 then
    update public.parent_orders set subtotal=subtotal+v_global_subtotal,tax_amount=tax_amount+v_global_tax,total_amount=total_amount+v_global_total where id=v_parent_id;
  else
    update public.parent_orders set subtotal=v_global_subtotal,tax_amount=v_global_tax,total_amount=v_global_total where id=v_parent_id;
  end if;
  select po.total_amount into v_total from public.parent_orders po where po.id=v_parent_id;
  return query select v_parent_id,v_order_number,v_total;
end;
$$;
revoke all on function public.create_parent_order_with_options_local(uuid,text,text) from public,anon,authenticated;
revoke all on function public.create_parent_order_with_options_unkeyed(uuid,text,text) from public,anon;

create or replace function public.snapshot_vendor_delivery_driver_mode()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.fulfillment_type='global' or new.vendor_id is null then
    new.fulfillment_type:='global'; new.delivery_driver_type:='global'; new.driver_id:=null; new.store_driver_id:=null;
  else
    new.fulfillment_type:='local';
    select coalesce(v.delivery_driver_mode,'platform') into new.delivery_driver_type from public.vendors v where v.id=new.vendor_id;
    new.delivery_driver_type:=coalesce(new.delivery_driver_type,'platform');
  end if;
  return new;
end;
$$;
drop trigger if exists orders_snapshot_delivery_driver_mode on public.orders;
create trigger orders_snapshot_delivery_driver_mode before insert on public.orders for each row execute function public.snapshot_vendor_delivery_driver_mode();

create or replace function public.validate_cart_item_inventory()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  v_cart_vendor uuid; v_product_vendor uuid; v_scope text; v_price numeric; v_discount numeric; v_stock integer; v_available boolean;
  v_vendor_mode text; v_variant_count integer; v_active_count integer; v_delta numeric:=0; v_source_status text;
begin
  if new.quantity<1 or new.quantity>99 then raise exception 'Invalid cart quantity' using errcode='22023'; end if;
  select c.vendor_id into v_cart_vendor from public.carts c where c.id=new.cart_id and c.user_id=auth.uid();
  if not found then raise exception 'Cart access required' using errcode='42501'; end if;
  select p.vendor_id,p.catalog_scope,p.price,p.discount_price,p.stock_quantity,p.is_available into v_product_vendor,v_scope,v_price,v_discount,v_stock,v_available
    from public.products p where p.id=new.product_id for share;
  if not found then raise exception 'Product not found' using errcode='23514'; end if;
  if v_scope='global' then
    if v_product_vendor is not null or v_cart_vendor is not null then raise exception 'Global products require a global cart' using errcode='23514'; end if;
    select s.source_status into v_source_status from public.global_product_sources s where s.product_id=new.product_id for share;
    if v_source_status is distinct from 'published' or not v_available or exists(select 1 from public.products where id=new.product_id and admin_deleted_at is not null) then raise exception 'Global product is unavailable' using errcode='23514'; end if;
    v_vendor_mode:='tracked';
  else
    if v_product_vendor is null or v_product_vendor is distinct from v_cart_vendor then raise exception 'Product belongs to a different store' using errcode='23514'; end if;
    select v.inventory_mode into v_vendor_mode from public.vendors v where v.id=v_product_vendor and v.status='approved' and v.is_open for share;
    if not found then raise exception 'Store is unavailable' using errcode='23514'; end if;
    if not v_available then raise exception 'Product is unavailable' using errcode='23514'; end if;
  end if;
  select count(*)::integer,count(*) filter(where pv.is_available)::integer into v_variant_count,v_active_count from public.product_variants pv where pv.product_id=new.product_id;
  if v_variant_count>0 then
    if v_active_count=0 then raise exception 'No price option is available' using errcode='23514'; end if;
    if new.variant_id is null then
      if v_active_count>1 then raise exception 'A price option must be selected' using errcode='22023'; end if;
      select pv.id into new.variant_id from public.product_variants pv where pv.product_id=new.product_id and pv.is_available order by pv.is_default desc,pv.sort_order,pv.id limit 1 for share;
    end if;
    select pv.price_delta into v_delta from public.product_variants pv where pv.id=new.variant_id and pv.product_id=new.product_id and pv.is_available for share;
    if not found then raise exception 'Selected price option is unavailable or does not belong to this product' using errcode='23514'; end if;
    if v_scope='global' then
      select pv.stock_quantity into v_stock from public.product_variants pv where pv.id=new.variant_id;
    end if;
  elsif new.variant_id is not null then raise exception 'Selected price option does not belong to this product' using errcode='23514'; end if;
  if v_vendor_mode='tracked' and v_stock<new.quantity then raise exception 'Insufficient stock' using errcode='P0001'; end if;
  new.unit_price:=v_price+coalesce(v_delta,0)+case when v_discount is not null and v_discount<v_price then v_discount-v_price else 0 end;
  if new.unit_price<=0 then raise exception 'Price must be positive' using errcode='23514'; end if;
  return new;
end;
$$;
revoke all on function public.validate_cart_item_inventory() from public,anon,authenticated;
drop trigger if exists cart_items_inventory_guard on public.cart_items;
create trigger cart_items_inventory_guard before insert or update of cart_id,product_id,quantity,variant_id,unit_price on public.cart_items for each row execute function public.validate_cart_item_inventory();

create or replace function public.post_merchant_order_distribution()
returns trigger language plpgsql security definer set search_path='' as $$
declare p public.payments%rowtype; v_has_payment boolean:=false; v_amount numeric(12,2); v_party text; entry public.merchant_ledger_entries%rowtype;
begin
  if new.vendor_id is null or new.fulfillment_type='global' then return new; end if;
  if new.status='delivered' and old.status is distinct from new.status then
    perform public.post_merchant_order_accrual(new.id);
    select * into p from public.payments where order_id=new.id; v_has_payment:=found;
    if new.payment_method='cash'::public.payment_method then
      v_amount:=case when v_has_payment then p.amount else new.total_amount end; v_party:=case when v_has_payment then p.collection_party else 'merchant' end;
      if v_party='merchant' then
        insert into public.merchant_ledger_entries(vendor_id,order_id,entry_type,gross_amount,net_amount,currency,payment_method,collection_party,reference,notes,effective_at,exchange_rate_to_base,idempotency_key)
        values(new.vendor_id,new.id,'cash_due',v_amount,-v_amount,coalesce(nullif(new.currency,''),'EGP'),new.payment_method,'merchant',new.order_number,'COD collection obligation accrued on delivery',coalesce(new.delivered_at,now()),coalesce(new.exchange_rate_to_base,1),'order:'||new.id::text||':cash-due')
        on conflict (idempotency_key) where idempotency_key is not null do nothing;
      end if;
    end if;
  elsif new.status='refunded' and old.status is distinct from new.status then
    for entry in select * from public.merchant_ledger_entries where order_id=new.id and entry_type in ('order_accrual','cash_due') and not exists(select 1 from public.merchant_ledger_entries r where r.reversal_of=merchant_ledger_entries.id) order by id loop
      insert into public.merchant_ledger_entries(vendor_id,order_id,entry_type,gross_amount,commission_amount,fee_amount,net_amount,currency,commission_rate,reference,notes,reversal_of,created_by,effective_at,exchange_rate_to_base,payment_method,collection_party,commission_basis,order_value,tax_amount,delivery_amount,service_fee_amount,component_policy,idempotency_key)
      values(entry.vendor_id,entry.order_id,'reversal',entry.gross_amount,entry.commission_amount,entry.fee_amount,-entry.net_amount,entry.currency,entry.commission_rate,'REV-'||entry.id::text,'Automatic reversal after order refund',entry.id,auth.uid(),now(),entry.exchange_rate_to_base,entry.payment_method,entry.collection_party,entry.commission_basis,entry.order_value,entry.tax_amount,entry.delivery_amount,entry.service_fee_amount,entry.component_policy,'reverse:'||entry.id::text)
      on conflict (idempotency_key) where idempotency_key is not null do nothing;
    end loop;
  end if;
  return new;
end;
$$;

create or replace function public.post_merchant_payment_event()
returns trigger language plpgsql security definer set search_path='' as $$
declare o public.orders%rowtype; v_net numeric(12,2):=0;
begin
  select * into o from public.orders where id=new.order_id;
  if not found or o.vendor_id is null or o.fulfillment_type='global' then return new; end if;
  if new.status='paid' and old.status is distinct from new.status then
    if new.method='cash'::public.payment_method and new.collection_party='admin' and o.status='delivered' and exists(select 1 from public.merchant_ledger_entries e where e.order_id=o.id and e.entry_type='cash_due') then v_net:=new.amount; end if;
    insert into public.merchant_ledger_entries(vendor_id,order_id,entry_type,gross_amount,net_amount,currency,payment_method,collection_party,reference,notes,effective_at,exchange_rate_to_base,idempotency_key)
      values(o.vendor_id,o.id,'payment_collection',new.amount,v_net,new.currency,new.method,new.collection_party,coalesce(new.provider_reference,o.order_number),'Payment confirmed; collection party recorded',coalesce(new.collected_at,now()),coalesce(new.exchange_rate_to_base,1),'payment:'||new.id::text||':collection')
      on conflict (idempotency_key) where idempotency_key is not null do nothing;
    if o.status='delivered' and new.method<>'cash'::public.payment_method then perform public.post_merchant_order_accrual(o.id); end if;
  elsif new.status='refunded' and old.status is distinct from new.status then
    if new.method='cash'::public.payment_method then
      if new.refund_party='admin' and (new.collection_party='merchant' or exists(
        select 1 from public.merchant_ledger_entries e where e.order_id=o.id and e.entry_type='cash_due'
      )) then
        v_net:=-new.amount;
      elsif new.collection_party='admin' and new.refund_party='merchant' and not exists(
        select 1 from public.merchant_ledger_entries e where e.order_id=o.id and e.entry_type='cash_due'
      ) then
        v_net:=new.amount;
      end if;
    end if;
    insert into public.merchant_ledger_entries(vendor_id,order_id,entry_type,gross_amount,net_amount,currency,payment_method,collection_party,refund_party,reference,notes,effective_at,exchange_rate_to_base,idempotency_key)
      values(o.vendor_id,o.id,'payment_refund',new.amount,v_net,new.currency,new.method,new.collection_party,new.refund_party,coalesce(new.raw_response->>'refund_reference',o.order_number),coalesce(new.raw_response->>'refund_reason','Refund recorded after external refund execution'),coalesce(new.refunded_at,now()),coalesce(new.exchange_rate_to_base,1),'payment:'||new.id::text||':refund')
      on conflict (idempotency_key) where idempotency_key is not null do nothing;
  end if;
  return new;
end;
$$;

notify pgrst,'reload schema';
commit;
