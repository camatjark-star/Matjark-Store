begin;

alter table public.global_financial_entries
  drop constraint if exists global_financial_entries_entry_type_check;
alter table public.global_financial_entries
  add constraint global_financial_entries_entry_type_check
    check (entry_type in ('supplier_cost','international_shipping','actual_fee','refund','reversal',
      'customer_payment','cod_collection','settlement'));

create or replace function public.reject_global_ledger_mutation()
returns trigger language plpgsql set search_path='' as $$
begin
  raise exception 'Global financial records are append-only; add a correcting entry instead' using errcode='23514';
end;
$$;
revoke all on function public.reject_global_ledger_mutation() from public,anon,authenticated;
drop trigger if exists global_financial_entries_append_only on public.global_financial_entries;
create trigger global_financial_entries_append_only before update or delete on public.global_financial_entries
  for each row execute function public.reject_global_ledger_mutation();

create or replace function public.cleanup_cancelled_global_order()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_fulfillment_id uuid;
begin
  if old.status is distinct from new.status and new.status='cancelled' and old.fulfillment_type='global' then
    update public.product_variants pv set stock_quantity=pv.stock_quantity+items.quantity
      from (select variant_id,sum(quantity)::integer as quantity from public.order_items where order_id=new.id and variant_id is not null group by variant_id) items
      where pv.id=items.variant_id;
    insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,
      reference,notes,idempotency_key,actor_id)
    select entry.fulfillment_id,entry.order_id,'reversal','reversed',-entry.amount,entry.currency,-entry.base_amount,entry.fx_rate,
      entry.id::text,'Append-only reversal of expected entry after customer order cancellation',
      'cancel-reversal:'||entry.id::text,auth.uid()
    from public.global_financial_entries entry
    where entry.order_id=new.id and entry.entry_state='expected'
      and not exists(select 1 from public.global_financial_entries reversal where reversal.idempotency_key='cancel-reversal:'||entry.id::text);
    update public.global_fulfillments set status='cancelled',updated_at=now() where order_id=new.id and status='awaiting_purchase'
      returning id into v_fulfillment_id;
    update public.parent_orders po set subtotal=greatest(0,po.subtotal-old.subtotal),tax_amount=greatest(0,po.tax_amount-old.tax_amount),
      delivery_fee=greatest(0,po.delivery_fee-old.delivery_fee),discount_amount=greatest(0,po.discount_amount-old.discount_amount),
      total_amount=greatest(0,po.total_amount-old.total_amount),
      status=case when not exists(select 1 from public.orders sibling where sibling.parent_order_id=po.id and sibling.status<>'cancelled') then 'cancelled' else po.status end
      where po.id=new.parent_order_id;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
      values(auth.uid(),'global_supplier_order_cancelled','global_fulfillment',v_fulfillment_id,
        jsonb_build_object('order_id',new.id,'payment_status',new.payment_status,'customer_refund_required',new.payment_status='paid'));
  end if;
  return new;
end;
$$;
revoke all on function public.cleanup_cancelled_global_order() from public,anon,authenticated;

create table if not exists public.global_customer_collections (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete restrict,
  fulfillment_id uuid not null references public.global_fulfillments(id) on delete restrict,
  amount numeric(14,2) not null check (amount>0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  fx_rate numeric(18,8) not null check (fx_rate>0),
  base_amount_egp numeric(14,2) not null check (base_amount_egp>0),
  collection_method text not null check (collection_method in ('cash','vodafone_cash','instapay','card','other')),
  reference text,
  note text not null default '',
  idempotency_key text not null unique,
  actor_id uuid references public.profiles(id) on delete set null,
  collected_at timestamptz not null default now()
);
create index if not exists global_customer_collections_order_idx on public.global_customer_collections(order_id,collected_at);
alter table public.global_customer_collections enable row level security;
revoke all on public.global_customer_collections from anon,authenticated;
grant select on public.global_customer_collections to authenticated;
drop policy if exists global_customer_collections_staff_read on public.global_customer_collections;
create policy global_customer_collections_staff_read on public.global_customer_collections for select to authenticated
  using (
    exists (
      select 1 from public.orders o
      where o.id=global_customer_collections.order_id
        and (o.customer_id=auth.uid() or (public.is_active_account() and
          (public.is_admin() or public.has_staff_permission('payments.manage') or public.has_staff_permission('orders.manage'))))
    )
  );
drop trigger if exists global_customer_collections_append_only on public.global_customer_collections;
create trigger global_customer_collections_append_only before update or delete on public.global_customer_collections
  for each row execute function public.reject_global_ledger_mutation();

create table if not exists public.global_financial_settlements (
  id uuid primary key default gen_random_uuid(),
  fulfillment_id uuid not null references public.global_fulfillments(id) on delete restrict,
  settlement_type text not null check (settlement_type in ('supplier','carrier','driver','platform')),
  amount numeric(14,2) not null check (amount>0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  fx_rate numeric(18,8) not null check (fx_rate>0),
  base_amount_egp numeric(14,2) not null check (base_amount_egp>0),
  reference text not null check (char_length(btrim(reference)) between 2 and 180),
  note text not null default '',
  idempotency_key text not null unique,
  actor_id uuid references public.profiles(id) on delete set null,
  settled_at timestamptz not null default now()
);
create index if not exists global_financial_settlements_timeline_idx on public.global_financial_settlements(settlement_type,settled_at desc);
alter table public.global_financial_settlements enable row level security;
revoke all on public.global_financial_settlements from anon,authenticated;
grant select on public.global_financial_settlements to authenticated;
drop policy if exists global_financial_settlements_finance_read on public.global_financial_settlements;
create policy global_financial_settlements_finance_read on public.global_financial_settlements for select to authenticated
  using (public.is_active_account() and (public.is_admin() or public.has_staff_permission('payments.manage')));
drop trigger if exists global_financial_settlements_append_only on public.global_financial_settlements;
create trigger global_financial_settlements_append_only before update or delete on public.global_financial_settlements
  for each row execute function public.reject_global_ledger_mutation();

create or replace function public.record_global_customer_collection(
  p_order_id uuid,p_amount numeric,p_collection_method text,p_reference text,p_note text,p_idempotency_key text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_order public.orders%rowtype; v_fulfillment uuid;
  v_existing public.global_customer_collections%rowtype; v_paid numeric(14,2); v_collected numeric(14,2);
  v_due numeric(14,2); v_id uuid; v_reference text:=nullif(left(btrim(coalesce(p_reference,'')),180),'');
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('payments.manage') or public.has_staff_permission('orders.manage')) then
    raise exception 'Payment or order management permission required' using errcode='42501';
  end if;
  if p_order_id is null or p_amount is null or p_amount<=0
    or p_collection_method not in ('cash','vodafone_cash','instapay','card','other')
    or char_length(coalesce(p_idempotency_key,'')) not between 8 and 160 then
    raise exception 'Global collection input is invalid' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('global-collection:'||p_idempotency_key,0));
  select * into v_existing from public.global_customer_collections where idempotency_key=p_idempotency_key;
  if found then
    if v_existing.order_id<>p_order_id or v_existing.amount<>round(p_amount,2) or v_existing.collection_method<>p_collection_method then
      raise exception 'Collection idempotency key was reused with different details' using errcode='22023';
    end if;
    return v_existing.id;
  end if;
  select * into v_order from public.orders where id=p_order_id and fulfillment_type='global' for update;
  if not found then raise exception 'Global customer order was not found' using errcode='P0002'; end if;
  if v_order.status<>'delivered' then raise exception 'COD collection can only be recorded after delivery' using errcode='23514'; end if;
  select f.id into v_fulfillment from public.global_fulfillments f where f.order_id=v_order.id order by f.created_at limit 1;
  if v_fulfillment is null then raise exception 'Global fulfillment record is missing' using errcode='23514'; end if;
  if not exists(select 1 from public.global_order_payment_allocations a where a.order_id=v_order.id and a.payment_mode='cod') then
    raise exception 'Global order does not have a COD allocation' using errcode='23514';
  end if;
  select coalesce(sum(p.amount),0) into v_paid from public.payments p where p.order_id=v_order.id and p.status='paid';
  select coalesce(sum(c.amount),0) into v_collected from public.global_customer_collections c where c.order_id=v_order.id;
  v_due:=round(v_order.total_amount-v_paid-v_collected,2);
  if round(p_amount,2)>v_due then raise exception 'Collection exceeds the remaining balance' using errcode='23514'; end if;
  insert into public.global_customer_collections(order_id,fulfillment_id,amount,currency,fx_rate,base_amount_egp,
    collection_method,reference,note,idempotency_key,actor_id)
  values(v_order.id,v_fulfillment,round(p_amount,2),'EGP',1,round(p_amount,2),p_collection_method,
    v_reference,left(coalesce(p_note,''),1000),p_idempotency_key,v_actor) returning id into v_id;
  insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,
    reference,notes,idempotency_key,actor_id)
  values(v_fulfillment,v_order.id,'cod_collection','actual',round(p_amount,2),'EGP',round(p_amount,2),1,
    v_reference,left(coalesce(p_note,''),1000),'cod-collection:'||p_idempotency_key,v_actor);
  if round(v_paid+v_collected+p_amount,2)>=round(v_order.total_amount,2) then
    update public.orders set payment_status='paid' where id=v_order.id;
  end if;
  return v_id;
end;
$$;
revoke all on function public.record_global_customer_collection(uuid,numeric,text,text,text,text) from public,anon;
grant execute on function public.record_global_customer_collection(uuid,numeric,text,text,text,text) to authenticated;

create or replace function public.record_global_financial_settlement(
  p_fulfillment_id uuid,p_settlement_type text,p_amount numeric,p_currency text,p_fx_rate numeric,p_reference text,p_note text,p_idempotency_key text
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_f public.global_fulfillments%rowtype; v_existing public.global_financial_settlements%rowtype; v_id uuid;
  v_amount numeric(14,2):=round(p_amount,2); v_currency text:=upper(coalesce(p_currency,'')); v_reference text:=btrim(coalesce(p_reference,''));
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('payments.manage')) then
    raise exception 'Payment management permission required' using errcode='42501';
  end if;
  if p_fulfillment_id is null or p_settlement_type not in ('supplier','carrier','driver','platform')
    or p_amount is null or p_amount<=0 or v_currency !~ '^[A-Z]{3}$' or p_fx_rate is null or p_fx_rate<=0
    or char_length(v_reference) not between 2 and 180 or char_length(coalesce(p_idempotency_key,'')) not between 8 and 160 then
    raise exception 'Financial settlement input is invalid' using errcode='22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('global-settlement:'||p_idempotency_key,0));
  select * into v_existing from public.global_financial_settlements where idempotency_key=p_idempotency_key;
  if found then
    if v_existing.fulfillment_id<>p_fulfillment_id or v_existing.settlement_type<>p_settlement_type or v_existing.amount<>v_amount then
      raise exception 'Settlement idempotency key was reused with different details' using errcode='22023';
    end if;
    return v_existing.id;
  end if;
  select * into v_f from public.global_fulfillments where id=p_fulfillment_id for update;
  if not found then raise exception 'Supplier fulfillment was not found' using errcode='P0002'; end if;
  insert into public.global_financial_settlements(fulfillment_id,settlement_type,amount,currency,fx_rate,base_amount_egp,reference,note,idempotency_key,actor_id)
    values(v_f.id,p_settlement_type,v_amount,v_currency,p_fx_rate,round(v_amount*p_fx_rate,2),v_reference,left(coalesce(p_note,''),1000),p_idempotency_key,v_actor)
    returning id into v_id;
  insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,
    reference,notes,idempotency_key,actor_id)
  values(v_f.id,v_f.order_id,'settlement','reconciled',v_amount,v_currency,round(v_amount*p_fx_rate,2),p_fx_rate,
    v_reference,p_settlement_type||' settlement: '||left(coalesce(p_note,''),800),'settlement:'||p_idempotency_key,v_actor);
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_financial_settlement_recorded','global_financial_settlement',v_id,
      jsonb_build_object('fulfillment_id',v_f.id,'settlement_type',p_settlement_type,'currency',v_currency,'base_amount_egp',round(v_amount*p_fx_rate,2)));
  return v_id;
end;
$$;
revoke all on function public.record_global_financial_settlement(uuid,text,numeric,text,numeric,text,text,text) from public,anon;
grant execute on function public.record_global_financial_settlement(uuid,text,numeric,text,numeric,text,text,text) to authenticated;

create or replace function public.record_paid_global_payment_to_ledger()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_order public.orders%rowtype; v_fulfillment uuid; v_type text;
begin
  if new.status is not distinct from old.status or new.status not in ('paid','refunded') then return new; end if;
  select * into v_order from public.orders where id=new.order_id and fulfillment_type='global';
  if not found then return new; end if;
  select f.id into v_fulfillment from public.global_fulfillments f where f.order_id=v_order.id order by f.created_at limit 1;
  if v_fulfillment is null then return new; end if;
  v_type:=case when new.status='paid' then 'customer_payment' else 'refund' end;
  insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,
    reference,notes,idempotency_key,actor_id)
  values(v_fulfillment,v_order.id,v_type,'actual',case when new.status='refunded' then -abs(new.amount) else abs(new.amount) end,
    coalesce(new.currency,'EGP'),case when new.status='refunded' then -abs(new.amount) else abs(new.amount) end,1,new.provider_reference,
    case when new.status='paid' then 'Customer payment accepted' else 'Customer payment refunded' end,
    'payment-ledger:'||new.id::text||':'||new.status,auth.uid()) on conflict(idempotency_key) do nothing;
  return new;
end;
$$;
revoke all on function public.record_paid_global_payment_to_ledger() from public,anon,authenticated;
drop trigger if exists payments_global_ledger_record on public.payments;
create trigger payments_global_ledger_record after update of status on public.payments
  for each row execute function public.record_paid_global_payment_to_ledger();

insert into public.global_financial_entries(fulfillment_id,order_id,entry_type,entry_state,amount,currency,base_amount,fx_rate,
  reference,notes,idempotency_key)
select fulfillment.id,order_row.id,case when payment.status='paid' then 'customer_payment' else 'refund' end,'actual',
  case when payment.status='refunded' then -abs(payment.amount) else abs(payment.amount) end,coalesce(payment.currency,'EGP'),
  case when payment.status='refunded' then -abs(payment.amount) else abs(payment.amount) end,1,payment.provider_reference,
  case when payment.status='paid' then 'Customer payment accepted (ledger backfill)' else 'Customer payment refunded (ledger backfill)' end,
  'payment-ledger:'||payment.id::text||':'||payment.status
from public.payments payment join public.orders order_row on order_row.id=payment.order_id and order_row.fulfillment_type='global'
join lateral (select f.id from public.global_fulfillments f where f.order_id=order_row.id order by f.created_at limit 1) fulfillment on true
where payment.status in ('paid','refunded')
on conflict(idempotency_key) do nothing;

create or replace function public.guard_global_cod_payment_status()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_mode text; v_collected numeric(14,2);
begin
  if new.payment_status::text='paid' and old.payment_status::text is distinct from new.payment_status::text
    and new.fulfillment_type='global' then
    select payment_mode into v_mode from public.global_order_payment_allocations where order_id=new.id;
    if v_mode='cod' then
      select coalesce((select sum(p.amount) from public.payments p where p.order_id=new.id and p.status='paid'),0)
        +coalesce((select sum(c.amount) from public.global_customer_collections c where c.order_id=new.id),0)
        into v_collected;
      if v_collected<new.total_amount then new.payment_status:='pending'::public.payment_status; end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_global_cod_payment_status() from public,anon,authenticated;
drop trigger if exists orders_global_cod_payment_status_guard on public.orders;
create trigger orders_global_cod_payment_status_guard before update of payment_status on public.orders
  for each row execute function public.guard_global_cod_payment_status();

create or replace function public.guard_global_purchase_deposit()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_allocation public.global_order_payment_allocations%rowtype; v_paid numeric(14,2);
begin
  if old.status='awaiting_purchase' and new.status in ('purchase_approved','purchased','processing','shipped','in_transit') then
    select * into v_allocation from public.global_order_payment_allocations where order_id=new.order_id;
    if found and v_allocation.payment_mode='cod' and v_allocation.amount_due_now_egp>0 then
      select coalesce(sum(p.amount),0) into v_paid from public.payments p where p.order_id=new.order_id and p.status='paid';
      if v_paid<v_allocation.amount_due_now_egp then raise exception 'Global COD shipping deposit must be accepted before supplier purchase' using errcode='23514'; end if;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_global_purchase_deposit() from public,anon,authenticated;
drop trigger if exists global_fulfillment_deposit_guard on public.global_fulfillments;
create trigger global_fulfillment_deposit_guard before update of status on public.global_fulfillments
  for each row execute function public.guard_global_purchase_deposit();

notify pgrst,'reload schema';
commit;
