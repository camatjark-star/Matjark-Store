begin;

alter table public.global_product_sources
  add column if not exists warehouse_id uuid references public.global_warehouses(id) on delete set null;
create index if not exists global_product_sources_warehouse_idx
  on public.global_product_sources(warehouse_id,source_status) where warehouse_id is not null;
alter table public.global_fulfillments
  add column if not exists customs_status text not null default 'not_arrived'
    check (customs_status in ('not_arrived','arrived','in_clearance','cleared','held','failed')),
  add column if not exists arrived_at_egypt timestamptz,
  add column if not exists customs_reference text,
  add column if not exists customs_note text not null default '',
  add column if not exists customs_updated_at timestamptz;

create or replace function public.set_global_product_warehouse(p_product_id uuid,p_warehouse_id uuid)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_source public.global_product_sources%rowtype; v_warehouse public.global_warehouses%rowtype;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  select * into v_source from public.global_product_sources where product_id=p_product_id for update;
  if not found then raise exception 'Global product source was not found' using errcode='P0002'; end if;
  if p_warehouse_id is not null then
    select * into v_warehouse from public.global_warehouses where id=p_warehouse_id for share;
    if not found or v_warehouse.status <> 'active' then raise exception 'Global warehouse is missing or inactive' using errcode='23514'; end if;
    if (v_warehouse.warehouse_type='supplier' and v_warehouse.supplier_id is distinct from v_source.supplier_id)
      or (v_warehouse.warehouse_type='platform' and v_warehouse.provider_id is distinct from v_source.provider_id) then
      raise exception 'Warehouse does not serve this product supplier' using errcode='23514';
    end if;
  end if;
  update public.global_product_sources set warehouse_id=p_warehouse_id,updated_at=now() where product_id=p_product_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_product_warehouse_changed','product',p_product_id,jsonb_build_object('warehouse_id',p_warehouse_id));
  return true;
end;
$$;
revoke all on function public.set_global_product_warehouse(uuid,uuid) from public,anon;
grant execute on function public.set_global_product_warehouse(uuid,uuid) to authenticated;

alter function public.create_global_catalog_product(jsonb)
  rename to create_global_catalog_product_before_warehouse_link;
revoke all on function public.create_global_catalog_product_before_warehouse_link(jsonb) from public,anon,authenticated;
create or replace function public.create_global_catalog_product(p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_product uuid; v_warehouse uuid:=nullif(p_input->>'warehouse_id','')::uuid;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('catalog.manage')) then
    raise exception 'Catalog management permission required' using errcode='42501';
  end if;
  v_product:=public.create_global_catalog_product_before_warehouse_link(p_input);
  if v_warehouse is not null then perform public.set_global_product_warehouse(v_product,v_warehouse); end if;
  return v_product;
end;
$$;
revoke all on function public.create_global_catalog_product(jsonb) from public,anon;
grant execute on function public.create_global_catalog_product(jsonb) to authenticated;

create or replace function public.record_global_customs_status(
  p_fulfillment_id uuid,p_status text,p_reference text,p_note text,p_occurred_at timestamptz default now()
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_f public.global_fulfillments%rowtype; v_ref text:=nullif(left(btrim(coalesce(p_reference,'')),180),'');
  v_note text:=left(btrim(coalesce(p_note,'')),1000); v_key text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then
    raise exception 'Order management permission required' using errcode='42501';
  end if;
  if p_fulfillment_id is null or p_status not in ('arrived','in_clearance','cleared','held','failed') or p_occurred_at is null
    or p_occurred_at>now()+interval '5 minutes' or (p_status in ('held','failed') and char_length(v_note)<3) then
    raise exception 'Customs event input is invalid' using errcode='22023';
  end if;
  select * into v_f from public.global_fulfillments where id=p_fulfillment_id for update;
  if not found then raise exception 'Supplier fulfillment was not found' using errcode='P0002'; end if;
  if v_f.status not in ('shipped','in_transit','delivered') and p_status='arrived' then
    raise exception 'Shipment must be in transit before recording arrival in Egypt' using errcode='23514';
  end if;
  if p_status in ('in_clearance','cleared','held','failed') and v_f.customs_status='not_arrived' then
    raise exception 'Shipment arrival in Egypt must be recorded first' using errcode='23514';
  end if;
  if v_f.customs_status='cleared' and p_status not in ('cleared','held') then
    raise exception 'Cleared customs records cannot return to clearance' using errcode='23514';
  end if;
  update public.global_fulfillments set customs_status=p_status,
    arrived_at_egypt=case when p_status='arrived' then coalesce(arrived_at_egypt,p_occurred_at) else arrived_at_egypt end,
    customs_reference=coalesce(v_ref,customs_reference),customs_note=v_note,customs_updated_at=now(),updated_at=now()
  where id=v_f.id;
  v_key:='customs:'||v_f.id::text||':'||to_char(p_occurred_at at time zone 'UTC','YYYYMMDDHH24MISSMS')||':'||p_status;
  insert into public.global_shipment_events(fulfillment_id,event_key,status,description,occurred_at,source)
    values(v_f.id,v_key,'customs_'||p_status,v_note,p_occurred_at,'manual') on conflict(fulfillment_id,event_key) do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_customs_status_recorded','global_fulfillment',v_f.id,
      jsonb_build_object('status',p_status,'reference_present',v_ref is not null,'note_present',v_note<>''));
  return true;
end;
$$;
revoke all on function public.record_global_customs_status(uuid,text,text,text,timestamptz) from public,anon;
grant execute on function public.record_global_customs_status(uuid,text,text,text,timestamptz) to authenticated;

notify pgrst,'reload schema';
commit;
