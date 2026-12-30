begin;

alter table public.global_fulfillments
  add column if not exists actual_product_cost numeric(14,2),
  add column if not exists actual_product_currency text,
  add column if not exists manual_purchase_document_path text,
  add column if not exists manual_purchase_note text not null default '',
  add column if not exists carrier_name text,
  add column if not exists origin_country text,
  add column if not exists destination_country text,
  add column if not exists estimated_delivery_at timestamptz;

alter table public.global_fulfillments
  drop constraint if exists global_fulfillments_actual_cost_check,
  add constraint global_fulfillments_actual_cost_check check (actual_product_cost is null or actual_product_cost >= 0);

create table if not exists public.global_international_shipments (
  id uuid primary key default gen_random_uuid(),
  fulfillment_id uuid not null unique references public.global_fulfillments(id) on delete cascade,
  carrier_name text,
  tracking_number text,
  tracking_url text,
  origin_country text,
  destination_country text,
  shipping_cost numeric(14,2) not null default 0 check (shipping_cost >= 0),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  estimated_delivery_at timestamptz,
  current_status text not null default 'awaiting_purchase',
  last_update_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.global_international_shipments enable row level security;
revoke all on public.global_international_shipments from anon,authenticated;

grant select on public.global_international_shipments to authenticated;

drop policy if exists global_fulfillments_customer_own on public.global_fulfillments;
create policy global_fulfillments_customer_own on public.global_fulfillments for select to authenticated
  using (exists (select 1 from public.orders o where o.id=global_fulfillments.order_id and o.customer_id=auth.uid()));

drop policy if exists global_shipment_events_customer_own on public.global_shipment_events;
create policy global_shipment_events_customer_own on public.global_shipment_events for select to authenticated
  using (exists (
    select 1 from public.global_fulfillments f join public.orders o on o.id=f.order_id
    where f.id=global_shipment_events.fulfillment_id and o.customer_id=auth.uid()
 ));

drop policy if exists global_international_shipments_customer_own on public.global_international_shipments;
create policy global_international_shipments_customer_own on public.global_international_shipments for select to authenticated
  using (exists (
    select 1 from public.global_fulfillments f join public.orders o on o.id=f.order_id
    where f.id=global_international_shipments.fulfillment_id and o.customer_id=auth.uid()
 ));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('global-purchase-documents','global-purchase-documents',false,20971520,array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists global_purchase_document_admin_upload on storage.objects;
create policy global_purchase_document_admin_upload on storage.objects for insert to authenticated
  with check (bucket_id='global-purchase-documents' and (
    public.is_admin() or public.has_staff_permission('orders.manage')
  ) and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$');

drop policy if exists global_purchase_document_admin_read on storage.objects;
create policy global_purchase_document_admin_read on storage.objects for select to authenticated
  using (bucket_id='global-purchase-documents' and (
    public.is_admin() or public.has_staff_permission('orders.manage')
  ));

drop policy if exists global_purchase_document_admin_delete on storage.objects;
create policy global_purchase_document_admin_delete on storage.objects for delete to authenticated
  using (bucket_id='global-purchase-documents' and (
    public.is_admin() or public.has_staff_permission('orders.manage')
  ));

create or replace function public.record_manual_global_purchase(
  p_fulfillment_id uuid,p_external_purchase_reference text,p_actual_cost numeric,p_currency text,
  p_purchased_at timestamptz,p_document_path text,p_note text,p_tracking_number text,p_tracking_url text,
  p_carrier_name text,p_origin_country text,p_destination_country text,p_estimated_delivery_at timestamptz
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid := auth.uid();
  v_f public.global_fulfillments%rowtype;
  v_ref text := nullif(left(btrim(coalesce(p_external_purchase_reference,'')),180),'');
  v_path text := nullif(left(btrim(coalesce(p_document_path,'')),500),'');
  v_url text := nullif(left(btrim(coalesce(p_tracking_url,'')),1500),'');
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then
    raise exception 'Order management permission required' using errcode='42501';
  end if;
  if v_ref is null or p_actual_cost is null or p_actual_cost < 0 or p_currency !~ '^[A-Z]{3}$'
    or p_purchased_at is null or (v_url is not null and v_url !~ '^https://[^[:space:]]{1,1500}$')
    or (p_document_path is not null and p_document_path<>'' and p_document_path !~ '^global-purchase-documents/[0-9a-f-]{36}/[^[:space:]]+$') then
    raise exception 'Manual purchase input is invalid' using errcode='22023';
  end if;
  select * into v_f from public.global_fulfillments where id=p_fulfillment_id for update;
  if not found then raise exception 'Supplier fulfillment not found' using errcode='P0002'; end if;
  if v_f.status <> 'purchase_approved' then raise exception 'Fulfillment must be approved before manual purchase' using errcode='23514'; end if;

  update public.global_fulfillments set
    status='purchased',external_purchase_reference=v_ref,actual_product_cost=p_actual_cost,
    actual_product_currency=p_currency,purchased_at=p_purchased_at,
    manual_purchase_document_path=v_path,manual_purchase_note=left(coalesce(p_note,''),1000),
    tracking_number=nullif(left(btrim(coalesce(p_tracking_number,'')),180),''),tracking_url=v_url,
    carrier_name=nullif(left(btrim(coalesce(p_carrier_name,'')),120),''),
    origin_country=nullif(upper(left(btrim(coalesce(p_origin_country,'')),2)),''),
    destination_country=nullif(upper(left(btrim(coalesce(p_destination_country,'')),2)),''),
    estimated_delivery_at=p_estimated_delivery_at,updated_at=now()
  where id=v_f.id;

  insert into public.global_international_shipments(
    fulfillment_id,carrier_name,tracking_number,tracking_url,origin_country,destination_country,
    shipping_cost,currency,estimated_delivery_at,current_status,last_update_at
  ) values(
    v_f.id,nullif(left(btrim(coalesce(p_carrier_name,'')),120),''),nullif(left(btrim(coalesce(p_tracking_number,'')),180),''),v_url,
    nullif(upper(left(btrim(coalesce(p_origin_country,'')),2)),''),nullif(upper(left(btrim(coalesce(p_destination_country,'')),2)),''),
    v_f.shipping_cost_snapshot,p_currency,p_estimated_delivery_at,'purchased',now()
  ) on conflict(fulfillment_id) do update set
    carrier_name=excluded.carrier_name,tracking_number=excluded.tracking_number,tracking_url=excluded.tracking_url,
    origin_country=excluded.origin_country,destination_country=excluded.destination_country,currency=excluded.currency,
    estimated_delivery_at=excluded.estimated_delivery_at,current_status='purchased',last_update_at=now(),updated_at=now();

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_manual_supplier_purchase_recorded','global_fulfillment',v_f.id,
      jsonb_build_object('external_purchase_reference_present',true,'document_attached',v_path is not null,'tracking_number_present',p_tracking_number is not null and p_tracking_number<>''));
  return true;
end;
$$;
revoke all on function public.record_manual_global_purchase(uuid,text,numeric,text,timestamptz,text,text,text,text,text,text,text,timestamptz) from public,anon;
grant execute on function public.record_manual_global_purchase(uuid,text,numeric,text,timestamptz,text,text,text,text,text,text,text,timestamptz) to authenticated;

commit;
