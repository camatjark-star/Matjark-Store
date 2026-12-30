begin;

create table if not exists public.global_shipping_quotes (
  id uuid primary key default gen_random_uuid(),
  origin_country text not null check (origin_country ~ '^[A-Z]{2}$'),
  destination_country text not null check (destination_country ~ '^[A-Z]{2}$'),
  shipping_mode text not null check (shipping_mode in ('direct','consolidation','hybrid')),
  carrier_name text not null check (char_length(btrim(carrier_name)) between 2 and 120),
  route jsonb not null default '{}'::jsonb,
  quoted_amount numeric(14,2) not null check (quoted_amount>=0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  fx_rate numeric(18,8) not null check (fx_rate>0),
  consolidation_fee_egp numeric(14,2) not null default 0 check (consolidation_fee_egp>=0),
  storage_handling_egp numeric(14,2) not null default 0 check (storage_handling_egp>=0),
  customs_egp numeric(14,2) not null default 0 check (customs_egp>=0),
  final_delivery_egp numeric(14,2) not null default 0 check (final_delivery_egp>=0),
  total_cost_egp numeric(14,2) generated always as
    (round(quoted_amount*fx_rate+consolidation_fee_egp+storage_handling_egp+customs_egp+final_delivery_egp,2)) stored,
  transit_days_min integer not null check (transit_days_min>=0),
  transit_days_max integer not null check (transit_days_max>=transit_days_min),
  shipment_count integer not null default 1 check (shipment_count between 1 and 10000),
  intermediate_warehouse_id uuid references public.global_warehouses(id) on delete restrict,
  quote_source text not null default 'manual' check (quote_source in ('manual','provider_api','carrier_api')),
  source_reference text not null,
  evidence_path text,
  note text not null default '',
  items_snapshot jsonb not null check (jsonb_typeof(items_snapshot)='array' and jsonb_array_length(items_snapshot)>0),
  status text not null default 'active' check (status in ('active','expired','cancelled')),
  quoted_at timestamptz not null default now(),
  expires_at timestamptz not null,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (expires_at>quoted_at),
  check ((shipping_mode='direct' and intermediate_warehouse_id is null) or shipping_mode<>'direct'),
  check (quote_source<>'manual' or char_length(btrim(source_reference)) between 3 and 180)
);
create index if not exists global_shipping_quotes_match_idx
  on public.global_shipping_quotes(origin_country,destination_country,status,expires_at desc,quoted_at desc);
alter table public.global_shipping_quotes enable row level security;
revoke all on public.global_shipping_quotes from anon,authenticated;
grant select on public.global_shipping_quotes to authenticated;
drop policy if exists global_shipping_quotes_staff_read on public.global_shipping_quotes;
create policy global_shipping_quotes_staff_read on public.global_shipping_quotes for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')));

alter table public.global_order_shipping_groups
  add column if not exists shipping_quote_id uuid references public.global_shipping_quotes(id) on delete restrict;

create or replace function public.canonical_global_shipping_quote_items(p_items jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare v_result jsonb;
begin
  if jsonb_typeof(p_items)<>'array' or jsonb_array_length(p_items)<1 or jsonb_array_length(p_items)>200 then
    raise exception 'Shipping quote items are invalid' using errcode='22023';
  end if;
  if exists(select 1 from jsonb_array_elements(p_items) item(value)
    where jsonb_typeof(item.value)<>'object' or coalesce(item.value->>'product_id','') !~* '^[0-9a-f-]{36}$'
      or coalesce(item.value->>'quantity','') !~ '^[1-9][0-9]{0,5}$'
      or (nullif(item.value->>'variant_id','') is not null and (item.value->>'variant_id') !~* '^[0-9a-f-]{36}$')) then
    raise exception 'Shipping quote items are invalid' using errcode='22023';
  end if;
  select jsonb_agg(jsonb_build_object('product_id',(item.value->>'product_id')::uuid::text,
      'variant_id',coalesce(nullif(item.value->>'variant_id','')::uuid::text,''),
      'quantity',(item.value->>'quantity')::integer)
    order by (item.value->>'product_id')::uuid::text,coalesce(nullif(item.value->>'variant_id','')::uuid::text,''))
    into v_result from jsonb_array_elements(p_items) item(value);
  return coalesce(v_result,'[]'::jsonb);
end;
$$;
revoke all on function public.canonical_global_shipping_quote_items(jsonb) from public,anon,authenticated;

create or replace function public.create_manual_global_shipping_quote(p_input jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_id uuid; v_origin text:=upper(btrim(coalesce(p_input->>'origin_country','')));
  v_destination text:=upper(btrim(coalesce(p_input->>'destination_country','')));
  v_mode text:=p_input->>'shipping_mode'; v_carrier text:=btrim(coalesce(p_input->>'carrier_name',''));
  v_amount numeric:=nullif(p_input->>'quoted_amount','')::numeric; v_currency text:=upper(coalesce(p_input->>'currency',''));
  v_fx numeric:=nullif(p_input->>'fx_rate','')::numeric; v_reference text:=btrim(coalesce(p_input->>'source_reference',''));
  v_evidence text:=nullif(btrim(coalesce(p_input->>'evidence_path','')),'');
  v_items jsonb; v_min integer:=coalesce(nullif(p_input->>'transit_days_min','')::integer,0);
  v_max integer:=coalesce(nullif(p_input->>'transit_days_max','')::integer,0);
  v_warehouse uuid:=nullif(p_input->>'intermediate_warehouse_id','')::uuid;
  v_expiry timestamptz:=coalesce(nullif(p_input->>'expires_at','')::timestamptz,now()+interval '1 day');
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage')) then
    raise exception 'Shipping quote management permission required' using errcode='42501';
  end if;
  v_items:=public.canonical_global_shipping_quote_items(p_input->'items');
  if v_origin !~ '^[A-Z]{2}$' or v_destination !~ '^[A-Z]{2}$'
    or v_mode not in ('direct','consolidation','hybrid') or char_length(v_carrier) not between 2 and 120
    or v_amount is null or v_amount<0 or v_currency !~ '^[A-Z]{3}$' or v_fx is null or v_fx<=0
    or v_min<0 or v_max<v_min or char_length(v_reference) not between 3 and 180 or v_expiry<=now()
    or (v_mode<>'direct' and v_warehouse is null) then
    raise exception 'Manual shipping quote input is invalid' using errcode='22023';
  end if;
  if v_evidence is not null and v_evidence !~ '^global-shipping-quote-documents/[0-9a-f-]{36}/[^[:space:]]{1,180}$' then
    raise exception 'Shipping quote evidence path is invalid' using errcode='22023';
  end if;
  insert into public.global_shipping_quotes(origin_country,destination_country,shipping_mode,carrier_name,route,quoted_amount,currency,fx_rate,
    consolidation_fee_egp,storage_handling_egp,customs_egp,final_delivery_egp,transit_days_min,transit_days_max,shipment_count,
    intermediate_warehouse_id,quote_source,source_reference,evidence_path,note,items_snapshot,expires_at,created_by)
  values(v_origin,v_destination,v_mode,v_carrier,coalesce(p_input->'route','{}'::jsonb),v_amount,v_currency,v_fx,
    coalesce(nullif(p_input->>'consolidation_fee_egp','')::numeric,0),coalesce(nullif(p_input->>'storage_handling_egp','')::numeric,0),
    coalesce(nullif(p_input->>'customs_egp','')::numeric,0),coalesce(nullif(p_input->>'final_delivery_egp','')::numeric,0),v_min,v_max,
    coalesce(nullif(p_input->>'shipment_count','')::integer,1),v_warehouse,'manual',v_reference,v_evidence,
    left(coalesce(p_input->>'note',''),1000),v_items,v_expiry,v_actor)
  returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_shipping_quote_created','global_shipping_quote',v_id,
      jsonb_build_object('origin_country',v_origin,'destination_country',v_destination,'shipping_mode',v_mode,
        'total_cost_egp',round(v_amount*v_fx+coalesce(nullif(p_input->>'consolidation_fee_egp','')::numeric,0)
          +coalesce(nullif(p_input->>'storage_handling_egp','')::numeric,0)+coalesce(nullif(p_input->>'customs_egp','')::numeric,0)
          +coalesce(nullif(p_input->>'final_delivery_egp','')::numeric,0),2),'quote_source','manual'));
  return v_id;
end;
$$;
revoke all on function public.create_manual_global_shipping_quote(jsonb) from public,anon;
grant execute on function public.create_manual_global_shipping_quote(jsonb) to authenticated;

create or replace function public.find_global_shipping_quote_for_items(p_rows jsonb,p_origin_country text,p_destination_country text)
returns table(id uuid,total_cost_egp numeric)
language sql stable security definer set search_path='' as $$
  select q.id,q.total_cost_egp
  from public.global_shipping_quotes q
  where q.origin_country=upper(p_origin_country) and q.destination_country=upper(p_destination_country)
    and q.status='active' and q.expires_at>now()
    and q.items_snapshot=public.canonical_global_shipping_quote_items(coalesce((
      select jsonb_agg(jsonb_build_object('product_id',line.value->>'product_id','variant_id',coalesce(line.value->>'variant_id',''),
        'quantity',line.value->>'quantity') order by line.value->>'product_id',coalesce(line.value->>'variant_id',''))
      from jsonb_array_elements(p_rows) line(value) where upper(coalesce(line.value->>'origin_country','ZZ'))=upper(p_origin_country)
    ),'[]'::jsonb))
  order by q.quoted_at desc,q.created_at desc limit 1;
$$;
revoke all on function public.find_global_shipping_quote_for_items(jsonb,text,text) from public,anon,authenticated;

do $$
declare v_definition text; v_updated text;
begin
  v_definition:=pg_get_functiondef('public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure);
  v_updated:=replace(v_definition,
    'insert into public.global_order_shipping_groups(parent_order_id,origin_country,supplier_shipping_egp,customer_shipping_fee_egp,charge_rate_percent)',
    'insert into public.global_order_shipping_groups(parent_order_id,origin_country,supplier_shipping_egp,customer_shipping_fee_egp,charge_rate_percent,shipping_quote_id)');
  if v_updated=v_definition then raise exception 'Global shipping quote snapshot column was not installed in checkout'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$public.calculate_global_customer_shipping_fee(round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),v_global_shipping_rate),$old$,
    $new$coalesce((select q.total_cost_egp from public.find_global_shipping_quote_for_items(v_global_rows,x.value->>'origin_country','EG') q),
          public.calculate_global_customer_shipping_fee(round(sum((x.value->>'shipping_cost')::numeric*(x.value->>'fx_rate')::numeric*(x.value->>'quantity')::integer),2),v_global_shipping_rate)),$new$);
  if v_updated=v_definition then raise exception 'Global checkout quote lookup could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    $old$v_global_shipping_rate
      from jsonb_array_elements(v_global_rows) x
      group by x.value->>'origin_country';$old$,
    $new$v_global_shipping_rate,
        (select q.id from public.find_global_shipping_quote_for_items(v_global_rows,x.value->>'origin_country','EG') q)
      from jsonb_array_elements(v_global_rows) x
      group by x.value->>'origin_country';$new$);
  if v_updated=v_definition then raise exception 'Global checkout quote id snapshot could not be installed'; end if;
  execute v_updated;
end;
$$;

create table if not exists public.global_supplier_negotiations (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.global_dropship_suppliers(id) on delete restrict,
  product_id uuid references public.products(id) on delete set null,
  external_reference text,
  status text not null default 'open' check (status in ('open','awaiting_supplier','agreed','rejected','closed')),
  subject text not null check (char_length(btrim(subject)) between 3 and 180),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists global_supplier_negotiations_supplier_idx
  on public.global_supplier_negotiations(supplier_id,status,updated_at desc);

create table if not exists public.global_supplier_negotiation_messages (
  id uuid primary key default gen_random_uuid(),
  negotiation_id uuid not null references public.global_supplier_negotiations(id) on delete restrict,
  sender_side text not null check (sender_side in ('matjark','supplier')),
  message_source text not null default 'manual' check (message_source in ('manual','provider_api')),
  body text not null check (char_length(btrim(body)) between 1 and 8000),
  attachment_path text,
  external_message_id text,
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(negotiation_id,external_message_id)
);
create index if not exists global_supplier_negotiation_messages_timeline_idx
  on public.global_supplier_negotiation_messages(negotiation_id,created_at,id);

create table if not exists public.global_supplier_negotiation_offers (
  id uuid primary key default gen_random_uuid(),
  negotiation_id uuid not null references public.global_supplier_negotiations(id) on delete restrict,
  offer_version integer not null check (offer_version>0),
  quantity integer not null check (quantity>0),
  unit_price numeric(14,4) not null check (unit_price>=0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  fx_rate numeric(18,8) not null check (fx_rate>0),
  shipping_amount numeric(14,4) not null default 0 check (shipping_amount>=0),
  offer_status text not null check (offer_status in ('proposed','accepted','rejected','withdrawn')),
  terms text not null default '',
  actor_id uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(negotiation_id,offer_version)
);
create index if not exists global_supplier_negotiation_offers_timeline_idx
  on public.global_supplier_negotiation_offers(negotiation_id,offer_version desc);

alter table public.global_supplier_negotiations enable row level security;
alter table public.global_supplier_negotiation_messages enable row level security;
alter table public.global_supplier_negotiation_offers enable row level security;
revoke all on public.global_supplier_negotiations,public.global_supplier_negotiation_messages,public.global_supplier_negotiation_offers from anon,authenticated;
grant select on public.global_supplier_negotiations,public.global_supplier_negotiation_messages,public.global_supplier_negotiation_offers to authenticated;
drop policy if exists global_supplier_negotiations_staff_read on public.global_supplier_negotiations;
create policy global_supplier_negotiations_staff_read on public.global_supplier_negotiations for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')));
drop policy if exists global_supplier_negotiation_messages_staff_read on public.global_supplier_negotiation_messages;
create policy global_supplier_negotiation_messages_staff_read on public.global_supplier_negotiation_messages for select to authenticated
  using (exists(select 1 from public.global_supplier_negotiations n where n.id=negotiation_id and
    (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage'))));
drop policy if exists global_supplier_negotiation_offers_staff_read on public.global_supplier_negotiation_offers;
create policy global_supplier_negotiation_offers_staff_read on public.global_supplier_negotiation_offers for select to authenticated
  using (exists(select 1 from public.global_supplier_negotiations n where n.id=negotiation_id and
    (public.is_admin() or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage'))));

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('global-shipping-quote-documents','global-shipping-quote-documents',false,20971520,
  array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('global-negotiation-documents','global-negotiation-documents',false,20971520,
  array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists global_shipping_quote_document_staff_manage on storage.objects;
create policy global_shipping_quote_document_staff_manage on storage.objects for all to authenticated
  using (bucket_id='global-shipping-quote-documents' and (public.is_admin() or public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage')))
  with check (bucket_id='global-shipping-quote-documents' and (public.is_admin() or public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage'))
    and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$');
drop policy if exists global_negotiation_document_staff_manage on storage.objects;
create policy global_negotiation_document_staff_manage on storage.objects for all to authenticated
  using (bucket_id='global-negotiation-documents' and (public.is_admin() or public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage')))
  with check (bucket_id='global-negotiation-documents' and (public.is_admin() or public.has_staff_permission('orders.manage') or public.has_staff_permission('catalog.manage'))
    and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$');

create or replace function public.create_global_supplier_negotiation(p_supplier_id uuid,p_product_id uuid,p_subject text,p_external_reference text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_subject text:=btrim(coalesce(p_subject,''));
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')) then raise exception 'Negotiation management permission required' using errcode='42501'; end if;
  if char_length(v_subject) not between 3 and 180 or not exists(select 1 from public.global_dropship_suppliers where id=p_supplier_id) then
    raise exception 'Supplier negotiation input is invalid' using errcode='22023'; end if;
  if p_product_id is not null and not exists(select 1 from public.global_product_sources where product_id=p_product_id and supplier_id=p_supplier_id) then
    raise exception 'Negotiation product does not belong to this supplier' using errcode='23514'; end if;
  insert into public.global_supplier_negotiations(supplier_id,product_id,external_reference,subject,created_by)
    values(p_supplier_id,p_product_id,nullif(left(btrim(coalesce(p_external_reference,'')),180),''),v_subject,v_actor) returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_supplier_negotiation_created','global_supplier_negotiation',v_id,jsonb_build_object('supplier_id',p_supplier_id,'product_id',p_product_id));
  return v_id;
end;
$$;
revoke all on function public.create_global_supplier_negotiation(uuid,uuid,text,text) from public,anon;
grant execute on function public.create_global_supplier_negotiation(uuid,uuid,text,text) to authenticated;

create or replace function public.append_global_supplier_negotiation_message(
  p_negotiation_id uuid,p_sender_side text,p_body text,p_attachment_path text default null,p_message_source text default 'manual',p_external_message_id text default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_path text:=nullif(btrim(coalesce(p_attachment_path,'')),'');
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')) then raise exception 'Negotiation management permission required' using errcode='42501'; end if;
  if p_sender_side not in ('matjark','supplier') or p_message_source<>'manual'
    or char_length(btrim(coalesce(p_body,''))) not between 1 and 8000 or not exists(select 1 from public.global_supplier_negotiations where id=p_negotiation_id and status not in ('closed','rejected')) then
    raise exception 'Negotiation message input is invalid' using errcode='22023'; end if;
  if v_path is not null and (v_path !~ '^global-negotiation-documents/[0-9a-f-]{36}/[^[:space:]]{1,180}$'
    or left(v_path,length('global-negotiation-documents/'||p_negotiation_id::text||'/'))<>
      'global-negotiation-documents/'||p_negotiation_id::text||'/') then
    raise exception 'Negotiation attachment path is invalid' using errcode='22023'; end if;
  insert into public.global_supplier_negotiation_messages(negotiation_id,sender_side,message_source,body,attachment_path,external_message_id,actor_id)
    values(p_negotiation_id,p_sender_side,p_message_source,btrim(p_body),v_path,nullif(left(btrim(coalesce(p_external_message_id,'')),180),''),v_actor)
    returning id into v_id;
  update public.global_supplier_negotiations set status=case when p_sender_side='matjark' then 'awaiting_supplier' else 'open' end,updated_at=now()
    where id=p_negotiation_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_supplier_negotiation_message_added','global_supplier_negotiation',p_negotiation_id,
      jsonb_build_object('sender_side',p_sender_side,'message_source',p_message_source,'attachment_present',v_path is not null));
  return v_id;
end;
$$;
revoke all on function public.append_global_supplier_negotiation_message(uuid,text,text,text,text,text) from public,anon;
grant execute on function public.append_global_supplier_negotiation_message(uuid,text,text,text,text,text) to authenticated;

create or replace function public.record_global_supplier_negotiation_offer(
  p_negotiation_id uuid,p_quantity integer,p_unit_price numeric,p_currency text,p_fx_rate numeric,p_shipping_amount numeric,p_offer_status text,p_terms text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid; v_version integer; v_currency text:=upper(coalesce(p_currency,''));
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('catalog.manage') or public.has_staff_permission('orders.manage')) then raise exception 'Negotiation management permission required' using errcode='42501'; end if;
  if not exists(select 1 from public.global_supplier_negotiations where id=p_negotiation_id and status not in ('closed','rejected'))
    or p_quantity is null or p_quantity<=0 or p_unit_price is null or p_unit_price<0 or p_fx_rate is null or p_fx_rate<=0
    or p_shipping_amount is null or p_shipping_amount<0 or v_currency !~ '^[A-Z]{3}$'
    or p_offer_status not in ('proposed','accepted','rejected','withdrawn') then raise exception 'Supplier offer input is invalid' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('global-negotiation:'||p_negotiation_id::text,0));
  select coalesce(max(offer_version),0)+1 into v_version from public.global_supplier_negotiation_offers where negotiation_id=p_negotiation_id;
  insert into public.global_supplier_negotiation_offers(negotiation_id,offer_version,quantity,unit_price,currency,fx_rate,shipping_amount,offer_status,terms,actor_id)
    values(p_negotiation_id,v_version,p_quantity,p_unit_price,v_currency,p_fx_rate,p_shipping_amount,p_offer_status,left(coalesce(p_terms,''),2000),v_actor)
    returning id into v_id;
  if p_offer_status='accepted' then update public.global_supplier_negotiations set status='agreed',updated_at=now() where id=p_negotiation_id; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_supplier_offer_recorded','global_supplier_negotiation_offer',v_id,
      jsonb_build_object('negotiation_id',p_negotiation_id,'offer_version',v_version,'quantity',p_quantity,'currency',v_currency,'status',p_offer_status));
  return v_id;
end;
$$;
revoke all on function public.record_global_supplier_negotiation_offer(uuid,integer,numeric,text,numeric,numeric,text,text) from public,anon;
grant execute on function public.record_global_supplier_negotiation_offer(uuid,integer,numeric,text,numeric,numeric,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
