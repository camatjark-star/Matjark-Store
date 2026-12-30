begin;

insert into public.app_settings(key,value)
values
  ('global_shipping.cod_deposit.rate_percent','50'::jsonb),
  ('global_shipping.cod_deposit.payment_method','null'::jsonb)
on conflict(key) do nothing;

alter table public.payments
  add column if not exists payment_component text not null default 'order_total';
alter table public.payments
  drop constraint if exists payments_payment_component_check,
  add constraint payments_payment_component_check
    check (payment_component in ('order_total','global_shipping_deposit','cash_on_delivery_balance'));

create or replace function public.guard_payment_collection_fields()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.order_id is distinct from old.order_id or new.method is distinct from old.method
     or new.amount is distinct from old.amount or new.currency is distinct from old.currency
     or new.exchange_rate_to_base is distinct from old.exchange_rate_to_base
     or new.payment_component is distinct from old.payment_component then
    raise exception 'Payment identity, component, and amount are immutable' using errcode='42501';
  end if;
  if new.status is distinct from old.status
     and coalesce(current_setting('matjark.payment_review_rpc',true),'')<>'on'
     and coalesce(auth.role(),'')<>'service_role' then
    raise exception 'Payment status must be changed through an authorized review' using errcode='42501';
  end if;
  if new.collection_party is distinct from old.collection_party
     and coalesce(current_setting('matjark.payment_collection_rpc',true),'')<>'on'
     and coalesce(auth.role(),'')<>'service_role' then
    raise exception 'Collection party must be set by an authorized payment review' using errcode='42501';
  end if;
  if new.refund_party is distinct from old.refund_party
     and coalesce(current_setting('matjark.payment_review_rpc',true),'')<>'on'
     and coalesce(auth.role(),'')<>'service_role' then
    raise exception 'Refund party must be set by an authorized payment review' using errcode='42501';
  end if;
  if old.status in ('paid','refunded') and new.collection_party is distinct from old.collection_party then
    raise exception 'Collection party cannot be changed after payment confirmation' using errcode='23514';
  end if;
  if old.status='refunded' and new.refund_party is distinct from old.refund_party then
    raise exception 'Refund party cannot be changed after refund confirmation' using errcode='23514';
  end if;
  if new.method<>'cash'::public.payment_method and new.collection_party<>'admin' then
    raise exception 'Non-cash payments are collected by the administration' using errcode='23514';
  end if;
  if new.status='paid' and old.status is distinct from 'paid' then
    new.collected_at:=coalesce(new.collected_at,now());
  end if;
  if new.status='refunded' and old.status is distinct from 'refunded' then
    new.refunded_at:=coalesce(new.refunded_at,now());
  end if;
  return new;
end;
$$;
revoke all on function public.guard_payment_collection_fields() from public,anon,authenticated;

create or replace function public.preserve_optional_import_stock()
returns trigger language plpgsql security definer set search_path='public','pg_temp' as $$
declare
  store_mode text;
  quantity_missing boolean;
begin
  quantity_missing:=coalesce(new.specifications->>'stock_quantity_missing','false')='true';
  if new.catalog_scope='global' then
    if quantity_missing and tg_op='UPDATE' then new.stock_quantity:=old.stock_quantity; end if;
    if quantity_missing then new.specifications:=coalesce(new.specifications,'{}'::jsonb)-'stock_quantity_missing'; end if;
    return new;
  end if;
  select v.inventory_mode into store_mode from public.vendors v where v.id=new.vendor_id;
  if not found then raise exception 'Store not found' using errcode='23503'; end if;
  if quantity_missing and store_mode='tracked' then raise exception 'Stock quantity is required for this store' using errcode='22023'; end if;
  if quantity_missing and tg_op='UPDATE' and store_mode<>'tracked' then new.stock_quantity:=old.stock_quantity; end if;
  if quantity_missing then new.specifications:=coalesce(new.specifications,'{}'::jsonb)-'stock_quantity_missing'; end if;
  return new;
end;
$$;
revoke all on function public.preserve_optional_import_stock() from public,anon,authenticated;

create or replace function public.require_open_vendor_for_order()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if public.is_admin() then return new; end if;
  if new.fulfillment_type='global'
     and coalesce(current_setting('matjark.global_checkout_rpc',true),'')='on' then
    return new;
  end if;
  if not exists(select 1 from public.vendors v where v.id=new.vendor_id and v.status='approved' and v.is_open) then
    raise exception 'This store is currently closed or unavailable';
  end if;
  return new;
end;
$$;
revoke all on function public.require_open_vendor_for_order() from public,anon,authenticated;

alter table public.global_fulfillments
  add column if not exists customer_subtotal_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists customer_tax_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists customer_shipping_fee_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists customer_total_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists shipping_deposit_rate_snapshot_percent numeric(5,2) not null default 0,
  add column if not exists shipping_deposit_amount_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists cash_on_delivery_amount_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists transfer_collected_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists cash_collected_snapshot_egp numeric(14,2) not null default 0,
  add column if not exists remaining_balance_snapshot_egp numeric(14,2) not null default 0;

alter table public.global_fulfillments
  drop constraint if exists global_fulfillments_customer_payment_snapshot_check,
  add constraint global_fulfillments_customer_payment_snapshot_check check (
    customer_subtotal_snapshot_egp >= 0 and customer_tax_snapshot_egp >= 0
    and customer_shipping_fee_snapshot_egp >= 0 and customer_total_snapshot_egp >= 0
    and shipping_deposit_rate_snapshot_percent between 0 and 100
    and shipping_deposit_amount_snapshot_egp >= 0 and cash_on_delivery_amount_snapshot_egp >= 0
    and transfer_collected_snapshot_egp >= 0 and cash_collected_snapshot_egp >= 0
    and remaining_balance_snapshot_egp >= 0
  );

create or replace function public.calculate_global_shipping_cod_deposit(
  p_customer_shipping_fee numeric,
  p_rate_percent numeric
)
returns numeric language plpgsql immutable set search_path='' as $$
begin
  if p_customer_shipping_fee is null or p_customer_shipping_fee<0
    or p_rate_percent is null or p_rate_percent<0 or p_rate_percent>100 then
    raise exception 'Global shipping deposit input is invalid' using errcode='22023';
  end if;
  return round(p_customer_shipping_fee*p_rate_percent/100,2);
end;
$$;
revoke all on function public.calculate_global_shipping_cod_deposit(numeric,numeric) from public,anon,authenticated;

create or replace function public.get_global_cod_deposit_policy()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_rate numeric(5,2);
  v_method text;
  v_methods jsonb;
begin
  if not public.has_staff_permission('payments.manage') then
    raise exception 'Payment review permission required' using errcode='42501';
  end if;
  select coalesce((s.value #>> '{}')::numeric,50) into v_rate
    from public.app_settings s where s.key='global_shipping.cod_deposit.rate_percent';
  select s.value #>> '{}' into v_method
    from public.app_settings s where s.key='global_shipping.cod_deposit.payment_method';
  select coalesce(jsonb_agg(m.method order by m.sort_order), '[]'::jsonb) into v_methods
  from (
    select 'instapay'::text as method,1 as sort_order where coalesce((select (s.value #>> '{}')::boolean from public.app_settings s where s.key='payments.instapay.enabled'),false)
    union all
    select 'vodafone_cash'::text,2 where coalesce((select (s.value #>> '{}')::boolean from public.app_settings s where s.key='payments.vodafone_cash.enabled'),false)
  ) m;
  return jsonb_build_object('rate_percent',coalesce(v_rate,50),'payment_method',v_method,'available_methods',v_methods);
end;
$$;
revoke all on function public.get_global_cod_deposit_policy() from public,anon;
grant execute on function public.get_global_cod_deposit_policy() to authenticated;

create or replace function public.set_global_cod_deposit_policy(p_rate_percent numeric,p_payment_method text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_method text:=nullif(btrim(coalesce(p_payment_method,'')),'');
begin
  if v_actor is null or not public.has_staff_permission('payments.manage') then
    raise exception 'Payment review permission required' using errcode='42501';
  end if;
  if p_rate_percent is null or p_rate_percent<0 or p_rate_percent>100 then
    raise exception 'Global COD deposit rate must be between 0 and 100' using errcode='22023';
  end if;
  if p_rate_percent>0 and v_method not in ('instapay','vodafone_cash') then
    raise exception 'A digital transfer method is required for COD deposits' using errcode='22023';
  end if;
  if v_method is not null and v_method not in ('instapay','vodafone_cash') then
    raise exception 'Unsupported COD deposit method' using errcode='22023';
  end if;
  if p_rate_percent>0 and not coalesce((
    select (s.value #>> '{}')::boolean from public.app_settings s
    where s.key='payments.'||v_method||'.enabled'
  ),false) then
    raise exception 'The selected COD deposit transfer method is disabled' using errcode='22023';
  end if;
  insert into public.app_settings(key,value,updated_by,updated_at)
    values('global_shipping.cod_deposit.rate_percent',to_jsonb(p_rate_percent),v_actor,now())
    on conflict(key) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
  insert into public.app_settings(key,value,updated_by,updated_at)
    values('global_shipping.cod_deposit.payment_method',to_jsonb(v_method),v_actor,now())
    on conflict(key) do update set value=excluded.value,updated_by=excluded.updated_by,updated_at=excluded.updated_at;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
    values(v_actor,'global_cod_shipping_deposit_policy_changed','app_setting',
      jsonb_build_object('rate_percent',p_rate_percent,'payment_method',v_method));
  return true;
end;
$$;
revoke all on function public.set_global_cod_deposit_policy(numeric,text) from public,anon;
grant execute on function public.set_global_cod_deposit_policy(numeric,text) to authenticated;

create or replace function public.refresh_global_fulfillment_payment_snapshot(p_order_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  update public.global_fulfillments f set
    customer_subtotal_snapshot_egp=coalesce(o.subtotal,0),
    customer_tax_snapshot_egp=coalesce(o.tax_amount,0),
    customer_shipping_fee_snapshot_egp=coalesce(o.delivery_fee,0),
    customer_total_snapshot_egp=coalesce(o.total_amount,0),
    shipping_deposit_rate_snapshot_percent=coalesce((
      select max(nullif(p.raw_response->>'cod_shipping_deposit_rate_percent','')::numeric)
      from public.payments p where p.order_id=o.id and p.payment_component in ('global_shipping_deposit','cash_on_delivery_balance')
    ),0),
    shipping_deposit_amount_snapshot_egp=coalesce((
      select sum(p.amount) from public.payments p where p.order_id=o.id and p.payment_component='global_shipping_deposit'
    ),0),
    cash_on_delivery_amount_snapshot_egp=coalesce((
      select sum(p.amount) from public.payments p where p.order_id=o.id and p.payment_component='cash_on_delivery_balance' and p.method='cash'
    ),0),
    transfer_collected_snapshot_egp=coalesce((
      select sum(p.amount) from public.payments p where p.order_id=o.id and p.status='paid' and p.method<>'cash'
    ),0),
    cash_collected_snapshot_egp=coalesce((
      select sum(p.amount) from public.payments p where p.order_id=o.id and p.status='paid' and p.method='cash'
    ),0),
    remaining_balance_snapshot_egp=greatest(coalesce(o.total_amount,0)-coalesce((
      select sum(p.amount) from public.payments p where p.order_id=o.id and p.status='paid'
    ),0),0)
  from public.orders o where f.order_id=o.id and o.id=p_order_id;
end;
$$;
revoke all on function public.refresh_global_fulfillment_payment_snapshot(uuid) from public,anon,authenticated;

create or replace function public.refresh_global_fulfillment_payment_snapshot_trigger()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_table_name='global_fulfillments' then
    perform public.refresh_global_fulfillment_payment_snapshot(new.order_id);
  elsif tg_op='DELETE' then
    perform public.refresh_global_fulfillment_payment_snapshot(old.order_id);
  else
    perform public.refresh_global_fulfillment_payment_snapshot(new.order_id);
    if tg_op='UPDATE' and old.order_id is distinct from new.order_id then
      perform public.refresh_global_fulfillment_payment_snapshot(old.order_id);
    end if;
  end if;
  return null;
end;
$$;
revoke all on function public.refresh_global_fulfillment_payment_snapshot_trigger() from public,anon,authenticated;
drop trigger if exists refresh_global_fulfillment_payment_after_payment on public.payments;
create trigger refresh_global_fulfillment_payment_after_payment
after insert or update or delete on public.payments
for each row execute function public.refresh_global_fulfillment_payment_snapshot_trigger();
drop trigger if exists refresh_global_fulfillment_payment_after_fulfillment on public.global_fulfillments;
create trigger refresh_global_fulfillment_payment_after_fulfillment
after insert on public.global_fulfillments
for each row execute function public.refresh_global_fulfillment_payment_snapshot_trigger();

update public.global_fulfillments f set
  customer_subtotal_snapshot_egp=coalesce(o.subtotal,0),
  customer_tax_snapshot_egp=coalesce(o.tax_amount,0),
  customer_shipping_fee_snapshot_egp=coalesce(o.delivery_fee,0),
  customer_total_snapshot_egp=coalesce(o.total_amount,0),
  cash_on_delivery_amount_snapshot_egp=coalesce((
    select sum(p.amount) from public.payments p where p.order_id=o.id and p.method='cash'
  ),0),
  transfer_collected_snapshot_egp=coalesce((
    select sum(p.amount) from public.payments p where p.order_id=o.id and p.status='paid' and p.method<>'cash'
  ),0),
  cash_collected_snapshot_egp=coalesce((
    select sum(p.amount) from public.payments p where p.order_id=o.id and p.status='paid' and p.method='cash'
  ),0),
  remaining_balance_snapshot_egp=greatest(coalesce(o.total_amount,0)-coalesce((
    select sum(p.amount) from public.payments p where p.order_id=o.id and p.status='paid'
  ),0),0)
from public.orders o where o.id=f.order_id;

do $$
declare
  v_function regprocedure:='public.create_parent_order_with_options_unkeyed(uuid,text,text)'::regprocedure;
  v_definition text;
  v_updated text;
begin
  v_definition:=pg_get_functiondef(v_function);
  if position('global_shipping_deposit' in v_definition)>0 then return; end if;
  v_updated:=replace(v_definition,
    '  v_supplier_tax numeric(12,2);',
    '  v_supplier_tax numeric(12,2);'||E'\n'||
    '  v_cod_deposit_rate numeric(5,2):=50;'||E'\n'||
    '  v_cod_deposit_method text;'||E'\n'||
    '  v_shipping_deposit numeric(12,2):=0;'
  );
  if v_updated=v_definition then raise exception 'Could not locate global checkout payment declarations'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    '  if v_global_shipping_rate<0 or v_global_shipping_rate>100 then raise exception ''Global shipping rate is invalid'' using errcode=''22023''; end if;',
    '  if v_global_shipping_rate<0 or v_global_shipping_rate>100 then raise exception ''Global shipping rate is invalid'' using errcode=''22023''; end if;'||E'\n'||
    '  select coalesce((select (setting.value #>> ''{}'')::numeric from public.app_settings setting where setting.key=''global_shipping.cod_deposit.rate_percent''),50),'||E'\n'||
    '    (select setting.value #>> ''{}'' from public.app_settings setting where setting.key=''global_shipping.cod_deposit.payment_method'')'||E'\n'||
    '    into v_cod_deposit_rate,v_cod_deposit_method;'||E'\n'||
    '  if v_cod_deposit_rate<0 or v_cod_deposit_rate>100 then raise exception ''Global COD deposit rate is invalid'' using errcode=''22023''; end if;'
  );
  if v_updated=v_definition then raise exception 'Could not locate global checkout shipping validation'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'insert into public.payments(order_id,method,status,amount,currency) values(v_order_id,p_payment_method::public.payment_method,''pending'',v_supplier_total+v_supplier_tax+v_supplier_delivery_fee,''EGP'');',
    $replacement$
    if p_payment_method='cash' and v_global_count>0 then
      v_shipping_deposit:=public.calculate_global_shipping_cod_deposit(v_supplier_delivery_fee,v_cod_deposit_rate);
      if v_shipping_deposit>0 then
        if v_cod_deposit_method not in ('instapay','vodafone_cash') or not coalesce((
          select (setting.value #>> '{}')::boolean from public.app_settings setting
          where setting.key='payments.'||v_cod_deposit_method||'.enabled'
        ),false) then
          raise exception 'Global COD deposit transfer method is not configured and enabled' using errcode='23514';
        end if;
      end if;
      if v_supplier_total+v_supplier_tax+v_supplier_delivery_fee-v_shipping_deposit>0 then
        insert into public.payments(order_id,method,status,amount,currency,payment_component,raw_response)
          values(v_order_id,'cash'::public.payment_method,'pending',v_supplier_total+v_supplier_tax+v_supplier_delivery_fee-v_shipping_deposit,'EGP',
            'cash_on_delivery_balance',jsonb_build_object('cod_shipping_deposit_rate_percent',v_cod_deposit_rate,'customer_shipping_fee_snapshot_egp',v_supplier_delivery_fee));
      end if;
      if v_shipping_deposit>0 then
        insert into public.payments(order_id,method,status,amount,currency,payment_component,raw_response)
          values(v_order_id,v_cod_deposit_method::public.payment_method,'pending',v_shipping_deposit,'EGP',
            'global_shipping_deposit',jsonb_build_object('cod_shipping_deposit_rate_percent',v_cod_deposit_rate,'customer_shipping_fee_snapshot_egp',v_supplier_delivery_fee));
      end if;
    else
      insert into public.payments(order_id,method,status,amount,currency,payment_component)
        values(v_order_id,p_payment_method::public.payment_method,'pending',v_supplier_total+v_supplier_tax+v_supplier_delivery_fee,'EGP','order_total');
    end if;
    $replacement$
  );
  if v_updated=v_definition then raise exception 'Could not locate global child payment insert'; end if;
  v_definition:=replace(v_updated,'insert into public.parent_orders(','insert into public.parent_orders as parent_order(');
  if v_definition=v_updated then raise exception 'Could not locate global-only parent order insert'; end if;
  v_updated:=replace(v_definition,'returning id,order_number into v_parent_id,v_order_number;',
    'returning parent_order.id,parent_order.order_number into v_parent_id,v_order_number;');
  if v_updated=v_definition then raise exception 'Could not qualify global parent order return columns'; end if;
  v_definition:=replace(v_updated,
    'insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_driver_type,fulfillment_type)',
    'perform set_config(''matjark.global_checkout_rpc'',''on'',true);'||E'\n'||
    '    insert into public.orders(parent_order_id,customer_id,vendor_id,address_id,status,payment_method,payment_status,subtotal,tax_amount,delivery_fee,discount_amount,total_amount,notes,delivery_driver_type,fulfillment_type)'
  );
  if v_definition=v_updated then raise exception 'Could not scope global child order insertion to checkout'; end if;
  v_updated:=replace(v_definition,'returning id into v_order_id;',
    'returning id into v_order_id;'||E'\n'||'    perform set_config(''matjark.global_checkout_rpc'',''off'',true);');
  if v_updated=v_definition then raise exception 'Could not reset global checkout order guard'; end if;
  execute v_updated;
end;
$$;

drop function if exists public.review_payment(uuid,public.payment_status,text,text,text);
create function public.review_payment(
  p_payment_id uuid,p_status public.payment_status,p_reason text default null,
  p_collection_party text default null,p_collection_reference text default null
)
returns void language plpgsql security definer set search_path='' as $$
declare
  payment_row public.payments%rowtype;
  order_row public.orders%rowtype;
  note text:=left(btrim(coalesce(p_reason,'')),500);
  collection_reference text:=left(btrim(coalesce(p_collection_reference,'')),160);
  collector text;
  is_global boolean:=false;
  resulting_status public.payment_status;
  paid_amount numeric(14,2):=0;
  all_failed boolean:=false;
begin
  if not public.has_staff_permission('payments.manage') then
    raise exception 'Payment review permission required' using errcode='42501';
  end if;
  if p_status not in ('paid','failed') then raise exception 'Only approve or reject reviewable payments' using errcode='22023'; end if;
  if p_status='failed' and note='' then raise exception 'A rejection reason is required' using errcode='22023'; end if;
  select * into payment_row from public.payments where id=p_payment_id for update;
  if not found then raise exception 'Payment not found' using errcode='P0002'; end if;
  if payment_row.status<>'pending' then raise exception 'Only pending payments can be reviewed' using errcode='23514'; end if;
  if p_status='paid' and payment_row.method in ('vodafone_cash'::public.payment_method,'instapay'::public.payment_method)
     and payment_row.receipt_path is null then
    raise exception 'A payment receipt is required before approving this transfer' using errcode='23514';
  end if;
  select * into order_row from public.orders where id=payment_row.order_id for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  is_global:=order_row.fulfillment_type='global' or exists(select 1 from public.global_fulfillments f where f.order_id=order_row.id);
  if order_row.status in ('cancelled','refunded') then
    raise exception 'Cancelled or refunded orders cannot be approved as paid' using errcode='23514';
  end if;
  if p_status='paid' and is_global and payment_row.method='cash'::public.payment_method
     and order_row.status<>'delivered'
     and not exists(select 1 from public.global_fulfillments f where f.order_id=order_row.id and f.status='delivered') then
    raise exception 'Global cash can be recorded only after delivery' using errcode='23514';
  end if;
  collector:=case
    when payment_row.method='cash'::public.payment_method and is_global then 'admin'
    when payment_row.method='cash'::public.payment_method then coalesce(nullif(p_collection_party,''),'merchant')
    else 'admin'
  end;
  if collector not in ('merchant','admin') or (payment_row.method<>'cash'::public.payment_method and collector<>'admin') then
    raise exception 'Invalid payment collection party' using errcode='22023';
  end if;
  if p_status='paid' and payment_row.method='cash'::public.payment_method
     and collector='admin' and length(collection_reference)<3 then
    raise exception 'Administration cash collection requires a receipt reference' using errcode='22023';
  end if;
  perform set_config('matjark.payment_collection_rpc','on',true);
  perform set_config('matjark.payment_review_rpc','on',true);
  update public.payments
  set status=p_status,
      collection_party=case when p_status='paid' then collector else collection_party end,
      provider_reference=case when p_status='paid' and payment_row.method='cash'::public.payment_method
        and collector='admin' then collection_reference else provider_reference end,
      collected_at=case when p_status='paid' then coalesce(collected_at,now()) else collected_at end,
      raw_response=coalesce(raw_response,'{}'::jsonb)||jsonb_build_object(
        'reviewed_by',auth.uid(),'reviewed_at',now(),'review_note',nullif(note,''),'collection_reference',nullif(collection_reference,'')
      )
  where id=payment_row.id;
  if is_global then
    select coalesce(sum(p.amount) filter(where p.status='paid'),0),
      coalesce(bool_and(p.status='failed'),false)
      into paid_amount,all_failed from public.payments p where p.order_id=payment_row.order_id;
    resulting_status:=case when paid_amount>=order_row.total_amount then 'paid'::public.payment_status
      when all_failed then 'failed'::public.payment_status else 'pending'::public.payment_status end;
  else
    resulting_status:=p_status;
  end if;
  update public.orders set payment_status=resulting_status where id=payment_row.order_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),case when p_status='paid' then 'payment_approved' else 'payment_rejected' end,
    'payment',payment_row.id,jsonb_build_object(
      'order_id',payment_row.order_id,'reason',nullif(note,''),'amount',payment_row.amount,'collection_party',collector,
      'collection_reference',nullif(collection_reference,''),'order_payment_status',resulting_status::text
    ));
end;
$$;
revoke all on function public.review_payment(uuid,public.payment_status,text,text,text) from public,anon;
grant execute on function public.review_payment(uuid,public.payment_status,text,text,text) to authenticated;

create or replace function public.recalculate_order_payment_status_after_payment_change(
  p_order_id uuid,p_local_status public.payment_status
)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_order public.orders%rowtype;
  v_paid_amount numeric(14,2):=0;
  v_all_failed boolean:=false;
  v_global boolean:=false;
begin
  select * into v_order from public.orders where id=p_order_id for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  v_global:=v_order.fulfillment_type='global' or exists(select 1 from public.global_fulfillments f where f.order_id=v_order.id);
  if not v_global then
    update public.orders set payment_status=p_local_status where id=v_order.id;
    return;
  end if;
  select coalesce(sum(p.amount) filter(where p.status='paid'),0),coalesce(bool_and(p.status='failed'),false)
    into v_paid_amount,v_all_failed from public.payments p where p.order_id=v_order.id;
  update public.orders set payment_status=case
    when v_paid_amount>=v_order.total_amount then 'paid'::public.payment_status
    when v_all_failed then 'failed'::public.payment_status
    else 'pending'::public.payment_status end
  where id=v_order.id;
end;
$$;
revoke all on function public.recalculate_order_payment_status_after_payment_change(uuid,public.payment_status) from public,anon,authenticated;

do $$
declare
  v_function regprocedure:='public.apply_payment_webhook(text,text,text,text,uuid,text,numeric,text,boolean,text[],jsonb)'::regprocedure;
  v_definition text:=pg_get_functiondef(v_function);
  v_updated text;
begin
  if position('recalculate_order_payment_status_after_payment_change' in v_definition)>0 then return; end if;
  v_updated:=replace(v_definition,
    'select * into p from public.payments where order_id=p_order_id for update;',
    'select * into p from public.payments where order_id=p_order_id'||E'\n'||
    '    and method::text=any(coalesce(p_allowed_methods,array[]::text[])) and amount=p_amount and upper(currency)=upper(p_currency)'||E'\n'||
    '    order by created_at,id limit 1 for update;'
  );
  if v_updated=v_definition then raise exception 'Could not locate payment webhook row selection'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'update public.orders set payment_status=''paid'' where id=o.id;',
    'perform public.recalculate_order_payment_status_after_payment_change(o.id,''paid''::public.payment_status);'
  );
  if v_updated=v_definition then raise exception 'Could not locate successful payment webhook status update'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'update public.orders set payment_status=''failed'' where id=o.id;',
    'perform public.recalculate_order_payment_status_after_payment_change(o.id,''failed''::public.payment_status);'
  );
  if v_updated=v_definition then raise exception 'Could not locate failed payment webhook status update'; end if;
  execute v_updated;
end;
$$;

create or replace function public.submit_payment_receipt(p_order_id uuid,p_payment_id uuid,p_storage_path text)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_expected_path text;
  v_paid_amount numeric(14,2):=0;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Active customer access required' using errcode='42501';
  end if;
  if p_order_id is null or p_payment_id is null or p_storage_path is null then
    raise exception 'Order, payment, and receipt are required' using errcode='22023';
  end if;
  select * into v_order from public.orders where id=p_order_id and customer_id=auth.uid() for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  if v_order.status in ('cancelled','refunded') then raise exception 'Cancelled or refunded orders cannot accept a payment receipt'; end if;
  select * into v_payment from public.payments where id=p_payment_id and order_id=v_order.id for update;
  if not found then raise exception 'Payment not found for this order' using errcode='P0002'; end if;
  if v_payment.method not in ('vodafone_cash','instapay') then raise exception 'A transfer receipt is not supported for this payment method'; end if;
  if v_payment.status not in ('pending','failed') then raise exception 'Only pending or rejected payments can receive a receipt'; end if;
  v_expected_path:=v_order.id::text||'/'||v_payment.id::text||'.receipt';
  if p_storage_path<>v_expected_path then raise exception 'Receipt path does not match the order'; end if;
  if not exists(
    select 1 from storage.objects s where s.bucket_id='payment-receipts' and s.name=v_expected_path
      and s.owner_id=auth.uid()::text and s.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')
      and (s.metadata->>'size')::bigint between 1 and 5242880
  ) then raise exception 'Receipt file is missing, invalid, or too large'; end if;
  perform set_config('matjark.payment_review_rpc','on',true);
  update public.payments set receipt_path=v_expected_path,receipt_submitted_at=now(),status='pending',
      raw_response=coalesce(raw_response,'{}'::jsonb)-'review_note'
    where id=v_payment.id;
  if v_order.fulfillment_type='global' or exists(select 1 from public.global_fulfillments f where f.order_id=v_order.id) then
    select coalesce(sum(p.amount) filter(where p.status='paid'),0) into v_paid_amount
      from public.payments p where p.order_id=v_order.id;
    update public.orders set payment_status=case when v_paid_amount>=v_order.total_amount then 'paid'::public.payment_status else 'pending'::public.payment_status end
      where id=v_order.id;
  else
    update public.orders set payment_status='pending' where id=v_order.id and payment_status is distinct from 'pending';
  end if;
  insert into public.notifications(user_id,title,body,data)
  select p.id,jsonb_build_object('ar','إيصال تحويل جديد','en','New payment receipt'),
    jsonb_build_object('ar','أرسل العميل إيصال دفع للطلب رقم '||v_order.order_number,'en','A customer submitted a payment receipt for order '||v_order.order_number),
    jsonb_build_object('order_id',v_order.id,'payment_id',v_payment.id,'href','/admin/payments')
  from public.profiles p
  where p.is_active and (
    p.role='super_admin'::public.user_role or
    (p.role='admin'::public.user_role and (
      not coalesce(p.staff_permissions_enforced,false) or
      exists(select 1 from public.staff_permission_grants g where g.profile_id=p.id and g.permission_key='payments.manage')
    ))
  );
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'payment_receipt_submitted','payment',v_payment.id,
    jsonb_build_object('order_id',v_order.id,'method',v_payment.method::text,'payment_component',v_payment.payment_component,'replaced_previous',v_payment.receipt_path is not null));
end;
$$;
revoke all on function public.submit_payment_receipt(uuid,uuid,text) from public,anon;
grant execute on function public.submit_payment_receipt(uuid,uuid,text) to authenticated;

create or replace function public.submit_payment_receipt(p_order_id uuid,p_storage_path text)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_payment_id uuid;
  v_payment_count integer;
begin
  select count(*),min(p.id) into v_payment_count,v_payment_id
    from public.payments p where p.order_id=p_order_id and p.method in ('vodafone_cash','instapay');
  if v_payment_count<>1 then raise exception 'Payment id is required when an order has zero or multiple transfer payments' using errcode='22023'; end if;
  perform public.submit_payment_receipt(p_order_id,v_payment_id,p_storage_path);
end;
$$;
revoke all on function public.submit_payment_receipt(uuid,text) from public,anon;
grant execute on function public.submit_payment_receipt(uuid,text) to authenticated;

create or replace function public.get_admin_payments_page(
  p_status text default 'all',p_page integer default 1,p_page_size integer default 25
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_total bigint;
  v_page integer:=greatest(1,least(coalesce(p_page,1),10000));
  v_size integer:=greatest(1,least(coalesce(p_page_size,25),100));
  v_items jsonb;
begin
  if not public.has_staff_permission('payments.manage') then raise exception 'Payment review permission required' using errcode='42501'; end if;
  if p_status is null or p_status not in ('all','pending','paid','failed','refunded') then raise exception 'Invalid payment status' using errcode='22023'; end if;
  select count(*) into v_total from public.payments p where p_status='all' or p.status::text=p_status;
  select coalesce(jsonb_agg(to_jsonb(page_rows) order by page_rows.created_at desc),'[]'::jsonb) into v_items
  from (
    select p.id,p.order_id,o.order_number,o.status::text as order_status,o.fulfillment_type,
      (select f.status from public.global_fulfillments f where f.order_id=o.id order by f.created_at limit 1) as fulfillment_status,
      p.method::text as method,p.payment_component,p.status::text as status,p.collection_party,p.amount,p.currency,
      p.provider_reference,p.receipt_path,p.receipt_submitted_at,p.collected_at,p.refunded_at,p.refund_party,
      jsonb_strip_nulls(jsonb_build_object('review_note',p.raw_response->'review_note',
        'refund_reason',p.raw_response->'refund_reason','refund_reference',p.raw_response->'refund_reference')) as raw_response,
      p.created_at
    from public.payments p join public.orders o on o.id=p.order_id
    where p_status='all' or p.status::text=p_status
    order by p.created_at desc limit v_size offset (v_page-1)*v_size
  ) page_rows;
  return jsonb_build_object('total_count',v_total,'items',v_items);
end;
$$;
revoke all on function public.get_admin_payments_page(text,integer,integer) from public,anon;
grant execute on function public.get_admin_payments_page(text,integer,integer) to authenticated;

select pg_notify('pgrst','reload schema');
commit;
