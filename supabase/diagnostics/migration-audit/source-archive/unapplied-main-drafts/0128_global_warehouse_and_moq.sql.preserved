begin;

create table if not exists public.global_warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9][a-z0-9_-]{1,39}$'),
  name text not null check (char_length(btrim(name)) between 2 and 160),
  warehouse_type text not null check (warehouse_type in ('matjark','supplier','platform','consolidation','egypt_receiving')),
  provider_id text references public.global_dropship_providers(id) on delete restrict,
  supplier_id uuid references public.global_dropship_suppliers(id) on delete restrict,
  country_code text not null check (country_code ~ '^[A-Z]{2}$'),
  city text not null default '',
  is_active boolean not null default true,
  capacity_units integer check (capacity_units is null or capacity_units >= 0),
  storage_fee_per_unit_day numeric(14,2) not null default 0 check (storage_fee_per_unit_day >= 0),
  handling_fee_per_unit numeric(14,2) not null default 0 check (handling_fee_per_unit >= 0),
  free_storage_days integer not null default 0 check (free_storage_days between 0 and 3650),
  currency text not null default 'EGP' check (currency ~ '^[A-Z]{3}$'),
  notes text not null default '',
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((warehouse_type in ('supplier','platform') and supplier_id is not null)
      or (warehouse_type not in ('supplier','platform') and supplier_id is null)),
  check (warehouse_type <> 'platform' or provider_id is not null)
);

alter table public.global_product_sources
  add column if not exists warehouse_id uuid references public.global_warehouses(id) on delete set null;
create index if not exists global_product_sources_warehouse_idx
  on public.global_product_sources(warehouse_id,source_status) where warehouse_id is not null;

create table if not exists public.global_warehouse_inventory (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.global_warehouses(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  variant_id uuid references public.product_variants(id) on delete restrict,
  on_hand integer not null default 0 check (on_hand >= 0),
  reserved integer not null default 0 check (reserved >= 0 and reserved <= on_hand),
  updated_at timestamptz not null default now()
);
create unique index if not exists global_warehouse_inventory_product_unique
  on public.global_warehouse_inventory(warehouse_id,product_id) where variant_id is null;
create unique index if not exists global_warehouse_inventory_variant_unique
  on public.global_warehouse_inventory(warehouse_id,product_id,variant_id) where variant_id is not null;

create table if not exists public.global_warehouse_movements (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.global_warehouses(id) on delete restrict,
  product_id uuid not null references public.products(id) on delete restrict,
  variant_id uuid references public.product_variants(id) on delete restrict,
  movement_type text not null check (movement_type in ('receipt','adjustment','reserve','release','dispatch')),
  delta_on_hand integer not null default 0,
  delta_reserved integer not null default 0,
  reference text,
  note text not null default '',
  idempotency_key text not null unique,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (delta_on_hand <> 0 or delta_reserved <> 0)
);
create index if not exists global_warehouse_movements_timeline_idx
  on public.global_warehouse_movements(warehouse_id,created_at desc);

alter table public.global_warehouses enable row level security;
alter table public.global_warehouse_inventory enable row level security;
alter table public.global_warehouse_movements enable row level security;
revoke all on public.global_warehouses,public.global_warehouse_inventory,public.global_warehouse_movements from anon,authenticated;
grant select on public.global_warehouses,public.global_warehouse_inventory,public.global_warehouse_movements to authenticated;
drop policy if exists global_warehouses_staff_read on public.global_warehouses;
create policy global_warehouses_staff_read on public.global_warehouses for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')));
drop policy if exists global_warehouse_inventory_staff_read on public.global_warehouse_inventory;
create policy global_warehouse_inventory_staff_read on public.global_warehouse_inventory for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')));
drop policy if exists global_warehouse_movements_staff_read on public.global_warehouse_movements;
create policy global_warehouse_movements_staff_read on public.global_warehouse_movements for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')));

create or replace function public.upsert_global_warehouse(p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_id uuid:=nullif(p_input->>'id','')::uuid;
  v_type text:=p_input->>'warehouse_type';
  v_provider text:=nullif(p_input->>'provider_id','');
  v_supplier uuid:=nullif(p_input->>'supplier_id','')::uuid;
  v_code text:=lower(btrim(coalesce(p_input->>'code','')));
  v_name text:=btrim(coalesce(p_input->>'name',''));
  v_country text:=upper(btrim(coalesce(p_input->>'country_code','')));
  v_active boolean:=coalesce((p_input->>'is_active')::boolean,true);
  v_capacity integer:=nullif(p_input->>'capacity_units','')::integer;
  v_storage numeric:=coalesce(nullif(p_input->>'storage_fee_per_unit_day','')::numeric,0);
  v_handling numeric:=coalesce(nullif(p_input->>'handling_fee_per_unit','')::numeric,0);
  v_free integer:=coalesce(nullif(p_input->>'free_storage_days','')::integer,0);
  v_currency text:=upper(coalesce(nullif(p_input->>'currency',''),'EGP'));
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if char_length(v_name) not between 2 and 160 or v_code !~ '^[a-z0-9][a-z0-9_-]{1,39}$'
    or v_type not in ('matjark','supplier','platform','consolidation','egypt_receiving')
    or v_country !~ '^[A-Z]{2}$' or (v_capacity is not null and v_capacity<0)
    or v_storage<0 or v_handling<0 or v_free not between 0 and 3650 or v_currency !~ '^[A-Z]{3}$'
    or (v_type in ('supplier','platform') and v_supplier is null)
    or (v_type not in ('supplier','platform') and v_supplier is not null)
    or (v_type='platform' and v_provider is null) then
    raise exception 'Global warehouse input is invalid' using errcode='22023';
  end if;
  if v_supplier is not null and not exists(select 1 from public.global_dropship_suppliers where id=v_supplier and (v_provider is null or provider_id=v_provider)) then
    raise exception 'Global warehouse supplier is invalid' using errcode='23514';
  end if;
  if v_id is null then
    insert into public.global_warehouses(code,name,warehouse_type,provider_id,supplier_id,country_code,city,is_active,capacity_units,
      storage_fee_per_unit_day,handling_fee_per_unit,free_storage_days,currency,notes,created_by)
    values(v_code,v_name,v_type,v_provider,v_supplier,v_country,left(coalesce(p_input->>'city',''),120),v_active,v_capacity,
      v_storage,v_handling,v_free,v_currency,left(coalesce(p_input->>'notes',''),1000),v_actor)
    returning id into v_id;
  else
    update public.global_warehouses set code=v_code,name=v_name,warehouse_type=v_type,provider_id=v_provider,supplier_id=v_supplier,
      country_code=v_country,city=left(coalesce(p_input->>'city',''),120),is_active=v_active,capacity_units=v_capacity,
      storage_fee_per_unit_day=v_storage,handling_fee_per_unit=v_handling,free_storage_days=v_free,currency=v_currency,
      notes=left(coalesce(p_input->>'notes',''),1000),updated_at=now()
    where id=v_id returning id into v_id;
    if not found then raise exception 'Global warehouse was not found' using errcode='P0002'; end if;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,case when p_input ? 'id' then 'global_warehouse_updated' else 'global_warehouse_created' end,
      'global_warehouse',v_id,jsonb_build_object('warehouse_type',v_type,'country_code',v_country,'is_active',v_active));
  return v_id;
end;
$$;
revoke all on function public.upsert_global_warehouse(jsonb) from public,anon;
grant execute on function public.upsert_global_warehouse(jsonb) to authenticated;

create or replace function public.adjust_global_warehouse_inventory(
  p_warehouse_id uuid,p_product_id uuid,p_variant_id uuid,p_delta_on_hand integer,p_delta_reserved integer,
  p_movement_type text,p_reference text,p_note text,p_idempotency_key text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_capacity integer; v_active boolean; v_inventory_id uuid;
  v_on_hand integer:=0; v_reserved integer:=0; v_new_on_hand integer; v_new_reserved integer;
  v_previous public.global_warehouse_movements%rowtype;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')) then
    raise exception 'Warehouse management permission required' using errcode='42501';
  end if;
  if p_warehouse_id is null or p_product_id is null or p_delta_on_hand is null or p_delta_reserved is null
    or p_movement_type not in ('receipt','adjustment','reserve','release','dispatch')
    or char_length(coalesce(p_idempotency_key,'')) not between 8 and 160
    or (p_delta_on_hand=0 and p_delta_reserved=0) then
    raise exception 'Warehouse movement input is invalid' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('global-warehouse:'||p_idempotency_key,0));
  select * into v_previous from public.global_warehouse_movements where idempotency_key=p_idempotency_key;
  if found then
    if v_previous.warehouse_id<>p_warehouse_id or v_previous.product_id<>p_product_id
      or v_previous.variant_id is distinct from p_variant_id or v_previous.delta_on_hand<>p_delta_on_hand
      or v_previous.delta_reserved<>p_delta_reserved or v_previous.movement_type<>p_movement_type then
      raise exception 'Warehouse idempotency key was reused with different movement details' using errcode='22023';
    end if;
    return true;
  end if;
  if not exists(select 1 from public.products where id=p_product_id and catalog_scope='global')
    or (p_variant_id is not null and not exists(select 1 from public.product_variants where id=p_variant_id and product_id=p_product_id)) then
    raise exception 'Global warehouse product or option was not found' using errcode='P0002';
  end if;
  select capacity_units,is_active into v_capacity,v_active from public.global_warehouses where id=p_warehouse_id for update;
  if not found then raise exception 'Global warehouse was not found' using errcode='P0002'; end if;
  if not v_active then raise exception 'Global warehouse is inactive' using errcode='23514'; end if;
  if p_variant_id is null then
    select id,on_hand,reserved into v_inventory_id,v_on_hand,v_reserved from public.global_warehouse_inventory
      where warehouse_id=p_warehouse_id and product_id=p_product_id and variant_id is null for update;
  else
    select id,on_hand,reserved into v_inventory_id,v_on_hand,v_reserved from public.global_warehouse_inventory
      where warehouse_id=p_warehouse_id and product_id=p_product_id and variant_id=p_variant_id for update;
  end if;
  v_new_on_hand:=v_on_hand+p_delta_on_hand;
  v_new_reserved:=v_reserved+p_delta_reserved;
  if v_new_on_hand<0 or v_new_reserved<0 or v_new_reserved>v_new_on_hand then
    raise exception 'Warehouse movement would make stock or reservations invalid' using errcode='23514';
  end if;
  if v_capacity is not null and (select coalesce(sum(on_hand),0) from public.global_warehouse_inventory where warehouse_id=p_warehouse_id)
    -v_on_hand+v_new_on_hand>v_capacity then
    raise exception 'Global warehouse capacity would be exceeded' using errcode='23514';
  end if;
  if v_inventory_id is null then
    insert into public.global_warehouse_inventory(warehouse_id,product_id,variant_id,on_hand,reserved)
      values(p_warehouse_id,p_product_id,p_variant_id,v_new_on_hand,v_new_reserved);
  else
    update public.global_warehouse_inventory set on_hand=v_new_on_hand,reserved=v_new_reserved,updated_at=now() where id=v_inventory_id;
  end if;
  insert into public.global_warehouse_movements(warehouse_id,product_id,variant_id,movement_type,delta_on_hand,delta_reserved,
    reference,note,idempotency_key,actor_id)
    values(p_warehouse_id,p_product_id,p_variant_id,p_movement_type,p_delta_on_hand,p_delta_reserved,
      nullif(left(btrim(coalesce(p_reference,'')),180),''),left(coalesce(p_note,''),1000),p_idempotency_key,v_actor);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_warehouse_inventory_moved','global_warehouse',p_warehouse_id,
      jsonb_build_object('product_id',p_product_id,'variant_id',p_variant_id,'movement_type',p_movement_type,
        'delta_on_hand',p_delta_on_hand,'delta_reserved',p_delta_reserved,'idempotency_key',p_idempotency_key));
  return true;
end;
$$;
revoke all on function public.adjust_global_warehouse_inventory(uuid,uuid,uuid,integer,integer,text,text,text,text) from public,anon;
grant execute on function public.adjust_global_warehouse_inventory(uuid,uuid,uuid,integer,integer,text,text,text,text) to authenticated;

create table if not exists public.global_moq_rules (
  id uuid primary key default gen_random_uuid(),
  scope text not null check (scope in ('global','provider','supplier','warehouse','category','product','variant')),
  provider_id text references public.global_dropship_providers(id) on delete cascade,
  supplier_id uuid references public.global_dropship_suppliers(id) on delete cascade,
  warehouse_id uuid references public.global_warehouses(id) on delete cascade,
  category_id uuid references public.categories(id) on delete cascade,
  product_id uuid references public.products(id) on delete cascade,
  variant_id uuid references public.product_variants(id) on delete cascade,
  minimum_quantity integer not null default 0 check (minimum_quantity between 0 and 1000000),
  minimum_order_value_egp numeric(14,2) not null default 0 check (minimum_order_value_egp>=0),
  is_active boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((scope='global' and provider_id is null and supplier_id is null and warehouse_id is null and category_id is null and product_id is null and variant_id is null)
    or (scope='provider' and provider_id is not null and supplier_id is null and warehouse_id is null and category_id is null and product_id is null and variant_id is null)
    or (scope='supplier' and supplier_id is not null and warehouse_id is null and category_id is null and product_id is null and variant_id is null)
    or (scope='warehouse' and warehouse_id is not null and supplier_id is null and category_id is null and product_id is null and variant_id is null)
    or (scope='category' and category_id is not null and supplier_id is null and warehouse_id is null and product_id is null and variant_id is null)
    or (scope='product' and product_id is not null and variant_id is null and supplier_id is null and warehouse_id is null and category_id is null)
    or (scope='variant' and variant_id is not null and supplier_id is null and warehouse_id is null and category_id is null and product_id is null))
);
create unique index if not exists global_moq_global_unique on public.global_moq_rules(scope) where scope='global';
create unique index if not exists global_moq_provider_unique on public.global_moq_rules(provider_id) where scope='provider';
create unique index if not exists global_moq_supplier_unique on public.global_moq_rules(supplier_id) where scope='supplier';
create unique index if not exists global_moq_warehouse_unique on public.global_moq_rules(warehouse_id) where scope='warehouse';
create unique index if not exists global_moq_category_unique on public.global_moq_rules(category_id) where scope='category';
create unique index if not exists global_moq_product_unique on public.global_moq_rules(product_id) where scope='product';
create unique index if not exists global_moq_variant_unique on public.global_moq_rules(variant_id) where scope='variant';
alter table public.global_moq_rules enable row level security;
revoke all on public.global_moq_rules from anon,authenticated;
grant select on public.global_moq_rules to authenticated;
drop policy if exists global_moq_rules_staff_read on public.global_moq_rules;
create policy global_moq_rules_staff_read on public.global_moq_rules for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage')));

create or replace function public.upsert_global_moq_rule(
  p_scope text,p_provider_id text,p_target_id uuid,p_minimum_quantity integer,p_minimum_order_value_egp numeric,p_is_active boolean default true
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_row public.global_moq_rules%rowtype;
  v_provider text; v_supplier uuid; v_warehouse uuid; v_category uuid; v_product uuid; v_variant uuid;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  if p_scope not in ('global','provider','supplier','warehouse','category','product','variant') or p_minimum_quantity is null
    or p_minimum_quantity<0 or p_minimum_order_value_egp is null or p_minimum_order_value_egp<0 then
    raise exception 'Global MOQ rule is invalid' using errcode='22023';
  end if;
  if p_scope='global' then
    if p_provider_id is not null or p_target_id is not null then raise exception 'Global MOQ cannot have a target' using errcode='22023'; end if;
  elsif p_scope='provider' then
    if p_provider_id is null or p_target_id is not null or not exists(select 1 from public.global_dropship_providers where id=p_provider_id) then
      raise exception 'Provider MOQ target is invalid' using errcode='22023'; end if;
    v_provider:=p_provider_id;
  elsif p_scope='supplier' then v_supplier:=p_target_id;
  elsif p_scope='warehouse' then v_warehouse:=p_target_id;
  elsif p_scope='category' then v_category:=p_target_id;
  elsif p_scope='product' then v_product:=p_target_id;
  elsif p_scope='variant' then v_variant:=p_target_id;
  end if;
  if p_scope in ('supplier','warehouse','category','product','variant') and p_target_id is null then raise exception 'MOQ target is required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('global-moq:'||p_scope||':'||coalesce(p_provider_id,p_target_id::text,'global'),0));
  select * into v_row from public.global_moq_rules r where r.scope=p_scope and
    ((p_scope='global') or (p_scope='provider' and r.provider_id=v_provider) or (p_scope='supplier' and r.supplier_id=v_supplier)
      or (p_scope='warehouse' and r.warehouse_id=v_warehouse) or (p_scope='category' and r.category_id=v_category)
      or (p_scope='product' and r.product_id=v_product) or (p_scope='variant' and r.variant_id=v_variant)) for update;
  if found then
    update public.global_moq_rules set minimum_quantity=p_minimum_quantity,minimum_order_value_egp=p_minimum_order_value_egp,
      is_active=coalesce(p_is_active,true),updated_at=now() where id=v_row.id returning * into v_row;
  else
    insert into public.global_moq_rules(scope,provider_id,supplier_id,warehouse_id,category_id,product_id,variant_id,
      minimum_quantity,minimum_order_value_egp,is_active,created_by)
    values(p_scope,v_provider,v_supplier,v_warehouse,v_category,v_product,v_variant,p_minimum_quantity,p_minimum_order_value_egp,
      coalesce(p_is_active,true),v_actor) returning * into v_row;
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_moq_rule_upserted','global_moq_rule',v_row.id,jsonb_build_object('scope',p_scope,
      'minimum_quantity',p_minimum_quantity,'minimum_order_value_egp',p_minimum_order_value_egp,'is_active',coalesce(p_is_active,true)));
  return v_row.id;
end;
$$;
revoke all on function public.upsert_global_moq_rule(text,text,uuid,integer,numeric,boolean) from public,anon;
grant execute on function public.upsert_global_moq_rule(text,text,uuid,integer,numeric,boolean) to authenticated;

create or replace function public.assert_global_cart_moq(p_customer_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid();
begin
  if v_actor is null or v_actor<>p_customer_id then raise exception 'Authentication required' using errcode='42501'; end if;
  if exists(
    with lines as (
      select ci.id as cart_item_id,ci.quantity,p.id as product_id,p.category_id,s.provider_id,s.supplier_id,s.warehouse_id,
        ci.variant_id,pv.id as selected_variant_id,
        round((case when p.discount_price is not null and p.discount_price<p.price then p.discount_price else p.price end)+coalesce(pv.price_delta,0),2) as unit_price
      from public.cart_items ci join public.carts c on c.id=ci.cart_id join public.products p on p.id=ci.product_id
      join public.global_product_sources s on s.product_id=p.id
      left join public.product_variants pv on pv.id=ci.variant_id and pv.product_id=p.id
      where c.user_id=p_customer_id and p.catalog_scope='global'
    ), resolved as (
      select l.*,r.id as rule_id,r.scope,r.minimum_quantity,r.minimum_order_value_egp,
        row_number() over(partition by l.cart_item_id order by case r.scope when 'variant' then 1 when 'product' then 2 when 'supplier' then 3
          when 'provider' then 4 when 'warehouse' then 5 when 'category' then 6 when 'global' then 7 else 99 end,r.created_at desc) as priority
      from lines l join public.global_moq_rules r on r.is_active and (
        (r.scope='variant' and r.variant_id=l.selected_variant_id) or (r.scope='product' and r.product_id=l.product_id)
        or (r.scope='supplier' and r.supplier_id=l.supplier_id) or (r.scope='provider' and r.provider_id=l.provider_id)
        or (r.scope='warehouse' and r.warehouse_id=l.warehouse_id) or (r.scope='category' and r.category_id=l.category_id) or r.scope='global'
      )
    ), effective as (select * from resolved where priority=1), totals as (
      select rule_id,min(minimum_quantity) as minimum_quantity,min(minimum_order_value_egp) as minimum_value,
        sum(quantity)::integer as quantity,sum(unit_price*quantity) as order_value from effective group by rule_id
    ) select 1 from totals where quantity<minimum_quantity or order_value<minimum_value
  ) then raise exception 'Global MOQ is not met' using errcode='23514'; end if;

  if exists(
    select 1 from public.cart_items ci join public.carts c on c.id=ci.cart_id
    join public.products p on p.id=ci.product_id join public.global_product_sources s on s.product_id=p.id
    left join public.global_warehouse_inventory wi on wi.warehouse_id=s.warehouse_id and wi.product_id=p.id
      and wi.variant_id is not distinct from ci.variant_id
    where c.user_id=p_customer_id and p.catalog_scope='global' and s.warehouse_id is not null
      and (wi.id is null or wi.on_hand-wi.reserved<ci.quantity)
  ) then raise exception 'Global warehouse stock is unavailable' using errcode='23514'; end if;
  return true;
end;
$$;
revoke all on function public.assert_global_cart_moq(uuid) from public,anon,authenticated;

do $$
declare v_definition text; v_updated text;
begin
  v_definition:=pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure);
  v_updated:=replace(v_definition,
    '  delete from public.cart_items ci using public.carts c,public.products p',
    '  perform public.assert_global_cart_moq(v_customer);'||E'\n'||
    '  delete from public.cart_items ci using public.carts c,public.products p');
  if v_updated=v_definition then raise exception 'Global MOQ checkout guard could not be installed'; end if;
  execute v_updated;
end;
$$;

notify pgrst,'reload schema';
commit;
