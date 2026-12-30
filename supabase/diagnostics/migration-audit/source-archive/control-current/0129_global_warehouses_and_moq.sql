begin;

create table if not exists public.global_warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9_-]{2,40}$'),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  warehouse_type text not null check (warehouse_type in ('internal','supplier','platform','consolidation','origin_forwarder','destination','carrier')),
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  city text not null default '' check (char_length(city)<=100),
  address text not null default '' check (char_length(address)<=500),
  provider_id text references public.global_dropship_providers(id) on delete restrict,
  supplier_id uuid references public.global_dropship_suppliers(id) on delete restrict,
  external_warehouse_id text,
  contact jsonb not null default '{}'::jsonb check (jsonb_typeof(contact)='object'),
  capacity_units integer check (capacity_units is null or capacity_units>=0),
  storage_fee_per_unit_day_egp numeric(14,4) not null default 0 check (storage_fee_per_unit_day_egp>=0),
  handling_fee_egp numeric(14,2) not null default 0 check (handling_fee_egp>=0),
  free_storage_days integer not null default 0 check (free_storage_days between 0 and 3650),
  accepts_multiple_suppliers boolean not null default false,
  supports_consolidation boolean not null default false,
  supports_repackaging boolean not null default false,
  supports_direct_shipping boolean not null default false,
  status text not null default 'active' check (status in ('active','paused','closed')),
  notes text not null default '' check (char_length(notes)<=2000),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (external_warehouse_id is null or (provider_id is not null and char_length(btrim(external_warehouse_id)) between 1 and 120)),
  check (supplier_id is null or warehouse_type='supplier')
);
create unique index if not exists global_warehouses_provider_external_uidx
  on public.global_warehouses(provider_id,external_warehouse_id) where external_warehouse_id is not null;
create index if not exists global_warehouses_country_status_idx
  on public.global_warehouses(country_code,status,warehouse_type);
create index if not exists global_warehouses_supplier_idx
  on public.global_warehouses(supplier_id) where supplier_id is not null;

create table if not exists public.global_warehouse_inventory (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.global_warehouses(id) on delete restrict,
  item_key text not null check (char_length(item_key) between 3 and 250),
  product_id uuid references public.products(id) on delete restrict,
  variant_id uuid references public.product_variants(id) on delete restrict,
  external_product_id text,
  quantity_on_hand integer not null default 0 check (quantity_on_hand>=0),
  unit_cost_egp numeric(14,2) check (unit_cost_egp is null or unit_cost_egp>=0),
  updated_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique(warehouse_id,item_key),
  check (num_nonnulls(product_id,variant_id,external_product_id)=1)
);
create index if not exists global_warehouse_inventory_product_idx
  on public.global_warehouse_inventory(product_id,warehouse_id) where product_id is not null;
create index if not exists global_warehouse_inventory_variant_idx
  on public.global_warehouse_inventory(variant_id,warehouse_id) where variant_id is not null;

create table if not exists public.global_warehouse_inventory_events (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.global_warehouses(id) on delete restrict,
  inventory_id uuid not null references public.global_warehouse_inventory(id) on delete restrict,
  quantity_delta integer not null check (quantity_delta<>0),
  quantity_before integer not null check (quantity_before>=0),
  quantity_after integer not null check (quantity_after>=0),
  reference text not null default '' check (char_length(reference)<=180),
  idempotency_key text not null unique check (char_length(idempotency_key) between 8 and 180),
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (quantity_after=quantity_before+quantity_delta)
);
create index if not exists global_warehouse_inventory_events_recent_idx
  on public.global_warehouse_inventory_events(warehouse_id,created_at desc);

create table if not exists public.global_moq_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 120),
  scope text not null check (scope in ('global','provider','supplier','warehouse','category','product','variant')),
  provider_id text references public.global_dropship_providers(id) on delete cascade,
  supplier_id uuid references public.global_dropship_suppliers(id) on delete cascade,
  warehouse_id uuid references public.global_warehouses(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  minimum_order_value_egp numeric(14,2) check (minimum_order_value_egp is null or minimum_order_value_egp>=0),
  minimum_quantity integer check (minimum_quantity is null or minimum_quantity>0),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (minimum_order_value_egp is not null or minimum_quantity is not null),
  check (
    (scope='global' and num_nonnulls(provider_id,supplier_id,warehouse_id,category_id,product_id,variant_id)=0) or
    (scope='provider' and provider_id is not null and num_nonnulls(supplier_id,warehouse_id,category_id,product_id,variant_id)=0) or
    (scope='supplier' and supplier_id is not null and num_nonnulls(provider_id,warehouse_id,category_id,product_id,variant_id)=0) or
    (scope='warehouse' and warehouse_id is not null and num_nonnulls(provider_id,supplier_id,category_id,product_id,variant_id)=0) or
    (scope='category' and category_id is not null and num_nonnulls(provider_id,supplier_id,warehouse_id,product_id,variant_id)=0) or
    (scope='product' and product_id is not null and num_nonnulls(provider_id,supplier_id,warehouse_id,category_id,variant_id)=0) or
    (scope='variant' and variant_id is not null and num_nonnulls(provider_id,supplier_id,warehouse_id,category_id,product_id)=0)
  )
);
create unique index if not exists global_moq_global_uidx on public.global_moq_rules(scope) where scope='global';
create unique index if not exists global_moq_provider_uidx on public.global_moq_rules(provider_id) where scope='provider';
create unique index if not exists global_moq_supplier_uidx on public.global_moq_rules(supplier_id) where scope='supplier';
create unique index if not exists global_moq_warehouse_uidx on public.global_moq_rules(warehouse_id) where scope='warehouse';
create unique index if not exists global_moq_category_uidx on public.global_moq_rules(category_id) where scope='category';
create unique index if not exists global_moq_product_uidx on public.global_moq_rules(product_id) where scope='product';
create unique index if not exists global_moq_variant_uidx on public.global_moq_rules(variant_id) where scope='variant';
create index if not exists global_moq_rules_active_scope_idx on public.global_moq_rules(scope,is_active,updated_at desc);

alter table public.global_warehouses enable row level security;
alter table public.global_warehouse_inventory enable row level security;
alter table public.global_warehouse_inventory_events enable row level security;
alter table public.global_moq_rules enable row level security;
revoke all on public.global_warehouses,public.global_warehouse_inventory,public.global_warehouse_inventory_events,public.global_moq_rules from anon,authenticated;
grant select on public.global_warehouses,public.global_warehouse_inventory,public.global_warehouse_inventory_events,public.global_moq_rules to authenticated;
drop policy if exists global_warehouses_catalog_staff_read on public.global_warehouses;
drop policy if exists global_warehouse_inventory_catalog_staff_read on public.global_warehouse_inventory;
drop policy if exists global_warehouse_inventory_events_catalog_staff_read on public.global_warehouse_inventory_events;
drop policy if exists global_moq_rules_catalog_staff_read on public.global_moq_rules;
create policy global_warehouses_catalog_staff_read on public.global_warehouses for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));
create policy global_warehouse_inventory_catalog_staff_read on public.global_warehouse_inventory for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));
create policy global_warehouse_inventory_events_catalog_staff_read on public.global_warehouse_inventory_events for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));
create policy global_moq_rules_catalog_staff_read on public.global_moq_rules for select to authenticated
  using (public.is_active_account() and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')));

create or replace function public.save_global_warehouse(p_warehouse_id uuid,p_payload jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_id uuid; v_before jsonb;
  v_code text:=upper(btrim(coalesce(p_payload->>'code','')));
  v_name text:=btrim(coalesce(p_payload->>'name',''));
  v_type text:=coalesce(p_payload->>'warehouse_type','');
  v_country text:=upper(btrim(coalesce(p_payload->>'country_code','')));
  v_provider text:=nullif(btrim(coalesce(p_payload->>'provider_id','')),'');
  v_supplier uuid:=nullif(p_payload->>'supplier_id','')::uuid;
  v_external text:=nullif(btrim(coalesce(p_payload->>'external_warehouse_id','')),'');
  v_contact jsonb:=case when jsonb_typeof(p_payload->'contact')='object' then p_payload->'contact' else '{}'::jsonb end;
  v_capacity integer:=nullif(p_payload->>'capacity_units','')::integer;
  v_storage numeric:=coalesce(nullif(p_payload->>'storage_fee_per_unit_day_egp','')::numeric,0);
  v_handling numeric:=coalesce(nullif(p_payload->>'handling_fee_egp','')::numeric,0);
  v_free_days integer:=coalesce(nullif(p_payload->>'free_storage_days','')::integer,0);
  v_status text:=coalesce(p_payload->>'status','active');
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_payload is null or jsonb_typeof(p_payload)<>'object' or v_code !~ '^[A-Z0-9_-]{2,40}$'
    or char_length(v_name) not between 2 and 120
    or v_type not in ('internal','supplier','platform','consolidation','origin_forwarder','destination','carrier')
    or v_country !~ '^[A-Z]{2}$' or char_length(coalesce(p_payload->>'city',''))>100
    or char_length(coalesce(p_payload->>'address',''))>500 or char_length(coalesce(p_payload->>'notes',''))>2000
    or (v_external is not null and (v_provider is null or char_length(v_external)>120))
    or (v_supplier is not null and v_type<>'supplier') or v_status not in ('active','paused','closed')
    or v_storage<0 or v_handling<0 or v_free_days not between 0 and 3650 or (v_capacity is not null and v_capacity<0) then
    raise exception 'Warehouse input is invalid' using errcode='22023';
  end if;
  if v_provider is not null and not exists(select 1 from public.global_dropship_providers where id=v_provider) then
    raise exception 'Warehouse provider was not found' using errcode='23503';
  end if;
  if v_supplier is not null and not exists(select 1 from public.global_dropship_suppliers where id=v_supplier and provider_id=v_provider) then
    raise exception 'Warehouse supplier does not match its provider' using errcode='23503';
  end if;
  if p_warehouse_id is null then
    insert into public.global_warehouses(code,name,warehouse_type,country_code,city,address,provider_id,supplier_id,external_warehouse_id,contact,capacity_units,
      storage_fee_per_unit_day_egp,handling_fee_egp,free_storage_days,accepts_multiple_suppliers,supports_consolidation,supports_repackaging,supports_direct_shipping,status,notes,created_by,updated_by)
    values(v_code,v_name,v_type,v_country,btrim(coalesce(p_payload->>'city','')),btrim(coalesce(p_payload->>'address','')),v_provider,v_supplier,v_external,v_contact,v_capacity,
      v_storage,v_handling,v_free_days,coalesce((p_payload->>'accepts_multiple_suppliers')::boolean,false),coalesce((p_payload->>'supports_consolidation')::boolean,false),
      coalesce((p_payload->>'supports_repackaging')::boolean,false),coalesce((p_payload->>'supports_direct_shipping')::boolean,false),v_status,btrim(coalesce(p_payload->>'notes','')),v_actor,v_actor)
    returning id into v_id;
  else
    select to_jsonb(w) into v_before from public.global_warehouses w where w.id=p_warehouse_id for update;
    if v_before is null then raise exception 'Warehouse was not found' using errcode='P0002'; end if;
    update public.global_warehouses set code=v_code,name=v_name,warehouse_type=v_type,country_code=v_country,city=btrim(coalesce(p_payload->>'city','')),
      address=btrim(coalesce(p_payload->>'address','')),provider_id=v_provider,supplier_id=v_supplier,external_warehouse_id=v_external,contact=v_contact,capacity_units=v_capacity,
      storage_fee_per_unit_day_egp=v_storage,handling_fee_egp=v_handling,free_storage_days=v_free_days,
      accepts_multiple_suppliers=coalesce((p_payload->>'accepts_multiple_suppliers')::boolean,false),supports_consolidation=coalesce((p_payload->>'supports_consolidation')::boolean,false),
      supports_repackaging=coalesce((p_payload->>'supports_repackaging')::boolean,false),supports_direct_shipping=coalesce((p_payload->>'supports_direct_shipping')::boolean,false),
      status=v_status,notes=btrim(coalesce(p_payload->>'notes','')),updated_by=v_actor,updated_at=now()
      where id=p_warehouse_id returning id into v_id;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,case when p_warehouse_id is null then 'global_warehouse_created' else 'global_warehouse_updated' end,'global_warehouse',v_id,
      jsonb_build_object('before',v_before,'after',jsonb_build_object('code',v_code,'name',v_name,'type',v_type,'country',v_country,'provider_id',v_provider,'supplier_id',v_supplier,'status',v_status)));
  return v_id;
end;
$$;
revoke all on function public.save_global_warehouse(uuid,jsonb) from public,anon;
grant execute on function public.save_global_warehouse(uuid,jsonb) to authenticated;

create or replace function public.adjust_global_warehouse_inventory(
  p_warehouse_id uuid,p_product_id uuid,p_variant_id uuid,p_external_product_id text,
  p_quantity_delta integer,p_unit_cost_egp numeric,p_reference text,p_idempotency_key text
)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_key text; v_inventory_id uuid;
  v_before integer:=0; v_after integer; v_event public.global_warehouse_inventory_events%rowtype;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_warehouse_id is null or p_quantity_delta is null or p_quantity_delta=0
    or num_nonnulls(p_product_id,p_variant_id,nullif(btrim(coalesce(p_external_product_id,'')),''))<>1
    or p_idempotency_key is null or char_length(btrim(p_idempotency_key)) not between 8 and 180
    or (p_unit_cost_egp is not null and p_unit_cost_egp<0) or char_length(coalesce(p_reference,''))>180 then
    raise exception 'Warehouse inventory adjustment is invalid' using errcode='22023';
  end if;
  if not exists(select 1 from public.global_warehouses where id=p_warehouse_id and status='active' for update) then
    raise exception 'An active warehouse is required' using errcode='23514';
  end if;
  if p_variant_id is not null and (p_product_id is null or not exists(select 1 from public.product_variants where id=p_variant_id and product_id=p_product_id)) then
    raise exception 'The warehouse variant must belong to its product' using errcode='23503';
  end if;
  v_key:=case when p_variant_id is not null then 'variant:'||p_variant_id::text
    when p_product_id is not null then 'product:'||p_product_id::text else 'external:'||btrim(p_external_product_id) end;
  perform pg_advisory_xact_lock(hashtextextended('warehouse-event:'||btrim(p_idempotency_key),0));
  select * into v_event from public.global_warehouse_inventory_events where idempotency_key=btrim(p_idempotency_key);
  if found then
    if v_event.warehouse_id<>p_warehouse_id or v_event.quantity_delta<>p_quantity_delta then
      raise exception 'Warehouse inventory idempotency key was reused with different input' using errcode='23505';
    end if;
    return jsonb_build_object('inventory_id',v_event.inventory_id,'quantity_before',v_event.quantity_before,'quantity_after',v_event.quantity_after,'replayed',true);
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_warehouse_id::text||':'||v_key,0));
  select id,quantity_on_hand into v_inventory_id,v_before from public.global_warehouse_inventory where warehouse_id=p_warehouse_id and item_key=v_key for update;
  v_before:=coalesce(v_before,0);
  v_after:=v_before+p_quantity_delta;
  if v_after<0 then raise exception 'Warehouse stock cannot fall below zero' using errcode='23514'; end if;
  if v_inventory_id is null then
    insert into public.global_warehouse_inventory(warehouse_id,item_key,product_id,variant_id,external_product_id,quantity_on_hand,unit_cost_egp,updated_by)
    values(p_warehouse_id,v_key,p_product_id,p_variant_id,nullif(btrim(coalesce(p_external_product_id,'')),''),v_after,p_unit_cost_egp,v_actor)
    returning id into v_inventory_id;
  else
    update public.global_warehouse_inventory set product_id=coalesce(p_product_id,product_id),variant_id=coalesce(p_variant_id,variant_id),
      external_product_id=coalesce(nullif(btrim(coalesce(p_external_product_id,'')),''),external_product_id),quantity_on_hand=v_after,
      unit_cost_egp=coalesce(p_unit_cost_egp,unit_cost_egp),updated_by=v_actor,updated_at=now() where id=v_inventory_id;
  end if;
  insert into public.global_warehouse_inventory_events(warehouse_id,inventory_id,quantity_delta,quantity_before,quantity_after,reference,idempotency_key,actor_id)
    values(p_warehouse_id,v_inventory_id,p_quantity_delta,v_before,v_after,btrim(coalesce(p_reference,'')),btrim(p_idempotency_key),v_actor);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_warehouse_inventory_adjusted','global_warehouse_inventory',v_inventory_id,
      jsonb_build_object('warehouse_id',p_warehouse_id,'delta',p_quantity_delta,'before',v_before,'after',v_after,'reference',btrim(coalesce(p_reference,'')),'idempotency_key',btrim(p_idempotency_key)));
  return jsonb_build_object('inventory_id',v_inventory_id,'quantity_before',v_before,'quantity_after',v_after,'replayed',false);
end;
$$;
revoke all on function public.adjust_global_warehouse_inventory(uuid,uuid,uuid,text,integer,numeric,text,text) from public,anon;
grant execute on function public.adjust_global_warehouse_inventory(uuid,uuid,uuid,text,integer,numeric,text,text) to authenticated;

create or replace function public.save_global_moq_rule(
  p_rule_id uuid,p_name text,p_scope text,p_provider_id text,p_target_id uuid,p_warehouse_id uuid,
  p_minimum_order_value_egp numeric,p_minimum_quantity integer,p_is_active boolean
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_id uuid; v_provider text:=nullif(btrim(coalesce(p_provider_id,'')),'');
  v_supplier uuid; v_category uuid; v_product uuid; v_variant uuid; v_lock_key text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if char_length(btrim(coalesce(p_name,''))) not between 2 and 120 or p_scope not in ('global','provider','supplier','warehouse','category','product','variant')
    or (p_minimum_order_value_egp is null and p_minimum_quantity is null) or p_minimum_order_value_egp<0 or p_minimum_quantity<=0 then
    raise exception 'MOQ rule input is invalid' using errcode='22023';
  end if;
  if p_scope='provider' and (v_provider is null or p_target_id is not null or p_warehouse_id is not null) then raise exception 'MOQ provider target is invalid' using errcode='22023'; end if;
  if p_scope='global' and (v_provider is not null or p_target_id is not null or p_warehouse_id is not null) then raise exception 'MOQ global target is invalid' using errcode='22023'; end if;
  if p_scope in ('supplier','category','product','variant') and (p_target_id is null or v_provider is not null or p_warehouse_id is not null) then raise exception 'MOQ target is invalid' using errcode='22023'; end if;
  if p_scope='warehouse' and (p_warehouse_id is null or p_target_id is not null or v_provider is not null) then raise exception 'MOQ warehouse target is invalid' using errcode='22023'; end if;
  if p_scope='warehouse' and not exists(select 1 from public.global_warehouses where id=p_warehouse_id and status='active' and provider_id is not null and external_warehouse_id is not null) then
    raise exception 'MOQ warehouse must be active and linked to an external provider warehouse' using errcode='22023';
  end if;
  if p_scope='supplier' then v_supplier:=p_target_id; elsif p_scope='category' then v_category:=p_target_id; elsif p_scope='product' then v_product:=p_target_id; elsif p_scope='variant' then v_variant:=p_target_id; end if;
  v_lock_key:=p_scope||':'||coalesce(v_provider,v_supplier::text,v_category::text,v_product::text,v_variant::text,p_warehouse_id::text,'global');
  perform pg_advisory_xact_lock(hashtextextended('global-moq:'||v_lock_key,0));
  if p_rule_id is not null then
    update public.global_moq_rules set name=btrim(p_name),scope=p_scope,provider_id=v_provider,supplier_id=v_supplier,warehouse_id=p_warehouse_id,
      category_id=v_category,product_id=v_product,variant_id=v_variant,minimum_order_value_egp=p_minimum_order_value_egp,
      minimum_quantity=p_minimum_quantity,is_active=coalesce(p_is_active,true),updated_by=v_actor,updated_at=now()
      where id=p_rule_id returning id into v_id;
    if v_id is null then raise exception 'MOQ rule was not found' using errcode='P0002'; end if;
  else
    select id into v_id from public.global_moq_rules where scope=p_scope and provider_id is not distinct from v_provider
      and supplier_id is not distinct from v_supplier and warehouse_id is not distinct from p_warehouse_id and category_id is not distinct from v_category
      and product_id is not distinct from v_product and variant_id is not distinct from v_variant for update;
    if v_id is null then
      insert into public.global_moq_rules(name,scope,provider_id,supplier_id,warehouse_id,category_id,product_id,variant_id,
        minimum_order_value_egp,minimum_quantity,is_active,created_by,updated_by)
      values(btrim(p_name),p_scope,v_provider,v_supplier,p_warehouse_id,v_category,v_product,v_variant,p_minimum_order_value_egp,p_minimum_quantity,coalesce(p_is_active,true),v_actor,v_actor)
      returning id into v_id;
    else
      update public.global_moq_rules set name=btrim(p_name),minimum_order_value_egp=p_minimum_order_value_egp,minimum_quantity=p_minimum_quantity,
        is_active=coalesce(p_is_active,true),updated_by=v_actor,updated_at=now() where id=v_id;
    end if;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_moq_rule_saved','global_moq_rule',v_id,jsonb_build_object('scope',p_scope,'provider_id',v_provider,'target_id',p_target_id,'warehouse_id',p_warehouse_id,
      'minimum_order_value_egp',p_minimum_order_value_egp,'minimum_quantity',p_minimum_quantity,'is_active',coalesce(p_is_active,true)));
  return v_id;
end;
$$;
revoke all on function public.save_global_moq_rule(uuid,text,text,text,uuid,uuid,numeric,integer,boolean) from public,anon;
grant execute on function public.save_global_moq_rule(uuid,text,text,text,uuid,uuid,numeric,integer,boolean) to authenticated;

create or replace function public.assert_global_moq(p_lines jsonb)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_rule record;
begin
  if jsonb_typeof(p_lines)<>'array' then raise exception 'Global checkout items are invalid' using errcode='22023'; end if;
  for v_rule in
    select chosen.id,chosen.name,chosen.scope,chosen.minimum_order_value_egp,chosen.minimum_quantity,
      sum((line.value->>'unit_price')::numeric*(line.value->>'quantity')::integer) as order_value,
      sum((line.value->>'quantity')::integer)::integer as order_quantity
    from jsonb_array_elements(p_lines) line
    cross join lateral (
      select rule.id,rule.name,rule.scope,rule.minimum_order_value_egp,rule.minimum_quantity
      from public.global_moq_rules rule
      where rule.is_active and (
        rule.scope='global'
        or (rule.scope='provider' and rule.provider_id=line.value->>'provider_id')
        or (rule.scope='supplier' and rule.supplier_id=(line.value->>'supplier_id')::uuid)
        or (rule.scope='warehouse' and exists(select 1 from public.global_warehouses warehouse
          where warehouse.id=rule.warehouse_id and warehouse.provider_id=line.value->>'provider_id'
            and warehouse.external_warehouse_id=nullif(line.value->>'warehouse_external_id','')))
        or (rule.scope='category' and rule.category_id=(line.value->>'category_id')::uuid)
        or (rule.scope='product' and rule.product_id=(line.value->>'product_id')::uuid)
        or (rule.scope='variant' and rule.variant_id=nullif(line.value->>'variant_id','')::uuid)
      )
      order by case rule.scope when 'variant' then 7 when 'product' then 6 when 'supplier' then 5 when 'warehouse' then 4 when 'provider' then 3 when 'category' then 2 else 1 end desc
      limit 1
    ) chosen
    group by chosen.id,chosen.name,chosen.scope,chosen.minimum_order_value_egp,chosen.minimum_quantity
  loop
    if (v_rule.minimum_order_value_egp is not null and v_rule.order_value<v_rule.minimum_order_value_egp)
      or (v_rule.minimum_quantity is not null and v_rule.order_quantity<v_rule.minimum_quantity) then
      raise exception 'Global MOQ was not met for rule %',v_rule.name using errcode='23514',
        detail=jsonb_build_object('rule_id',v_rule.id,'scope',v_rule.scope,'minimum_order_value_egp',v_rule.minimum_order_value_egp,
          'actual_order_value_egp',v_rule.order_value,'minimum_quantity',v_rule.minimum_quantity,'actual_quantity',v_rule.order_quantity)::text;
    end if;
  end loop;
  return true;
end;
$$;
revoke all on function public.assert_global_moq(jsonb) from public,anon,authenticated;

do $$
declare v_definition text; v_old text; v_new text;
begin
  v_definition:=pg_get_functiondef('public.create_parent_order_with_options_local(uuid,text,text)'::regprocedure);
  v_old:='order by (z.vendor_id=v_vendor.vendor_id) desc,z.id limit 1;';
  v_new:='order by (z.vendor_id=v_vendor.vendor_id) desc nulls last,z.id limit 1;';
  if position(v_old in v_definition)>0 then
    v_definition:=replace(v_definition,v_old,v_new);
  elsif position(v_new in v_definition)=0 then
    raise exception 'Could not prioritize the selected store delivery zone';
  end if;
  execute v_definition;

  v_definition:=pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure);
  v_old:='''supplier_id'',s.supplier_id,''provider_id'',s.provider_id,''currency''';
  v_new:='''supplier_id'',s.supplier_id,''provider_id'',s.provider_id,''category_id'',p.category_id,''warehouse_external_id'',coalesce(nullif(variant_source.cost_snapshot->>''warehouse_id'',''''),nullif(variant_source.cost_snapshot->>''source_warehouse_id'',''''),''''),''currency''';
  if position(v_old in v_definition)>0 then
    v_definition:=replace(v_definition,v_old,v_new);
  elsif position('warehouse_external_id' in v_definition)=0 then
    raise exception 'Could not add category and warehouse snapshots to global checkout';
  end if;
  v_old:='  delete from public.cart_items ci using';
  v_new:='  if v_global_count>0 then perform public.assert_global_moq(v_global_rows); end if;'||E'\n'||v_old;
  if position('public.assert_global_moq(v_global_rows)' in v_definition)=0 then
    if position(v_old in v_definition)=0 then raise exception 'Could not enforce global MOQ in checkout'; end if;
    v_definition:=replace(v_definition,v_old,v_new);
  end if;
  v_old:='update public.parent_orders set subtotal=subtotal+v_global_subtotal,tax_amount=tax_amount+v_global_tax,delivery_fee=delivery_fee+v_global_delivery_total,total_amount=total_amount+v_global_total where id=v_parent_id;';
  v_new:='update public.parent_orders as parent_order set subtotal=parent_order.subtotal+v_global_subtotal,tax_amount=parent_order.tax_amount+v_global_tax,delivery_fee=parent_order.delivery_fee+v_global_delivery_total,total_amount=parent_order.total_amount+v_global_total where parent_order.id=v_parent_id;';
  if position(v_old in v_definition)>0 then
    v_definition:=replace(v_definition,v_old,v_new);
  elsif position('total_amount=parent_order.total_amount+v_global_total' in v_definition)=0 then
    raise exception 'Could not qualify the parent total in global checkout';
  end if;
  execute v_definition;
end;
$$;

do $$
declare v_definition text;
begin
  v_definition:=pg_get_functiondef('public.commit_merchant_ledger_backfill(uuid)'::regprocedure);
  if position('on conflict(order_id,entry_type) do nothing' in v_definition)>0 then
    v_definition:=replace(v_definition,'on conflict(order_id,entry_type) do nothing','on conflict(order_id) where entry_type=''order_accrual'' do nothing');
  elsif position('on conflict(order_id) where entry_type=''order_accrual'' do nothing' in v_definition)=0 then
    raise exception 'Could not make historical ledger posting idempotent';
  end if;
  execute v_definition;
end;
$$;

commit;
