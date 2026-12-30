-- Extend the existing append-only merchant ledger; do not rewrite historic entries.
alter table public.vendors
  add column if not exists finance_include_tax boolean not null default false,
  add column if not exists finance_include_delivery boolean not null default false,
  add column if not exists finance_include_service_fee boolean not null default false;

alter table public.payments
  add column if not exists collection_party text not null default 'admin',
  add column if not exists collected_at timestamptz,
  add column if not exists refunded_at timestamptz,
  add column if not exists refund_party text;

update public.payments
set collection_party = case when method = 'cash'::public.payment_method then 'merchant' else 'admin' end;

alter table public.payments
  drop constraint if exists payments_collection_party_check;
alter table public.payments
  add constraint payments_collection_party_check check (collection_party in ('merchant','admin'));
alter table public.payments
  add constraint payments_non_cash_collected_by_admin_check
  check (method = 'cash'::public.payment_method or collection_party = 'admin');
alter table public.payments
  drop constraint if exists payments_refund_party_check;
alter table public.payments
  add constraint payments_refund_party_check check (refund_party is null or refund_party in ('merchant','admin'));

alter table public.merchant_ledger_entries
  add column if not exists idempotency_key text,
  add column if not exists payment_method public.payment_method,
  add column if not exists collection_party text,
  add column if not exists refund_party text,
  add column if not exists commission_basis numeric(12,2) not null default 0,
  add column if not exists order_value numeric(12,2) not null default 0,
  add column if not exists tax_amount numeric(12,2) not null default 0,
  add column if not exists delivery_amount numeric(12,2) not null default 0,
  add column if not exists service_fee_amount numeric(12,2) not null default 0,
  add column if not exists component_policy jsonb not null default '{}'::jsonb;

alter table public.merchant_ledger_entries
  drop constraint if exists merchant_ledger_entries_entry_type_check;
alter table public.merchant_ledger_entries
  add constraint merchant_ledger_entries_entry_type_check
  check (entry_type in (
    'order_accrual','commission','adjustment','reversal','payout',
    'cash_due','payment_collection','payment_refund','admin_cash_receipt'
  ));
alter table public.merchant_ledger_entries
  add constraint merchant_ledger_collection_party_check
  check (collection_party is null or collection_party in ('merchant','admin'));
alter table public.merchant_ledger_entries
  drop constraint if exists merchant_ledger_refund_party_check;
alter table public.merchant_ledger_entries
  add constraint merchant_ledger_refund_party_check
  check (refund_party is null or refund_party in ('merchant','admin'));
alter table public.merchant_ledger_entries
  add constraint merchant_ledger_component_amounts_check
  check (commission_basis >= 0 and order_value >= 0 and tax_amount >= 0 and delivery_amount >= 0 and service_fee_amount >= 0);

alter table public.merchant_ledger_entries
  drop constraint if exists merchant_ledger_entries_order_id_entry_type_key;
create unique index if not exists merchant_ledger_one_order_accrual_idx
  on public.merchant_ledger_entries(order_id) where entry_type = 'order_accrual';
create unique index if not exists merchant_ledger_idempotency_idx
  on public.merchant_ledger_entries(idempotency_key) where idempotency_key is not null;
create unique index if not exists merchant_ledger_one_settlement_payout_idx
  on public.merchant_ledger_entries(settlement_id)
  where entry_type = 'payout' and settlement_id is not null;
create index if not exists merchant_ledger_vendor_effective_id_idx
  on public.merchant_ledger_entries(vendor_id,effective_at desc,id desc);

alter table public.merchant_settlements
  add column if not exists idempotency_key uuid;
create unique index if not exists merchant_settlement_idempotency_idx
  on public.merchant_settlements(idempotency_key) where idempotency_key is not null;

create or replace function public.guard_merchant_settlement_update()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.vendor_id is distinct from old.vendor_id or new.amount is distinct from old.amount
     or new.currency is distinct from old.currency or new.method is distinct from old.method
     or new.idempotency_key is distinct from old.idempotency_key or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Settlement financial identity is immutable' using errcode='42501';
  end if;
  if old.status in ('paid','rejected') then
    raise exception 'Finalized settlement records are immutable' using errcode='42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_merchant_settlement_update() from public,anon,authenticated;
drop trigger if exists guard_merchant_settlement_update on public.merchant_settlements;
create trigger guard_merchant_settlement_update
before update on public.merchant_settlements
for each row execute function public.guard_merchant_settlement_update();

drop function if exists public.review_payment(uuid,public.payment_status,text);
drop function if exists public.review_payment(uuid,public.payment_status,text,text);
create or replace function public.review_payment(
  p_payment_id uuid,
  p_status public.payment_status,
  p_reason text default null,
  p_collection_party text default null,
  p_collection_reference text default null
)
returns void language plpgsql security definer set search_path='' as $$
declare
  payment_row public.payments%rowtype;
  order_row public.orders%rowtype;
  note text:=left(btrim(coalesce(p_reason,'')),500);
  collection_reference text:=left(btrim(coalesce(p_collection_reference,'')),160);
  collector text;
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
  if order_row.status in ('cancelled','refunded') then
    raise exception 'Cancelled or refunded orders cannot be approved as paid' using errcode='23514';
  end if;
  collector:=case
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
        'reviewed_by',auth.uid(),'reviewed_at',now(),'review_note',nullif(note,'')
      )
  where id=payment_row.id;
  update public.orders set payment_status=p_status where id=payment_row.order_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),case when p_status='paid' then 'payment_approved' else 'payment_rejected' end,
    'payment',payment_row.id,jsonb_build_object(
      'order_id',payment_row.order_id,'reason',nullif(note,''),'amount',payment_row.amount,'collection_party',collector
      ,'collection_reference',nullif(collection_reference,'')
    ));
end;
$$;
revoke all on function public.review_payment(uuid,public.payment_status,text,text,text) from public,anon;
grant execute on function public.review_payment(uuid,public.payment_status,text,text,text) to authenticated;

create or replace function public.submit_payment_receipt(p_order_id uuid,p_storage_path text)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_expected_path text;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Active customer access required' using errcode='42501';
  end if;
  if p_order_id is null or p_storage_path is null then raise exception 'Order and receipt are required' using errcode='22023'; end if;
  select * into v_order from public.orders where id=p_order_id and customer_id=auth.uid() for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  if v_order.status in ('cancelled','refunded') then raise exception 'Cancelled or refunded orders cannot accept a payment receipt'; end if;
  select * into v_payment from public.payments where order_id=v_order.id for update;
  if not found then raise exception 'Payment not found' using errcode='P0002'; end if;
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
  update public.payments
  set receipt_path=v_expected_path,receipt_submitted_at=now(),status='pending',
      raw_response=coalesce(raw_response,'{}'::jsonb)-'review_note'
  where id=v_payment.id;
  update public.orders set payment_status='pending'
  where id=v_order.id and payment_status is distinct from 'pending';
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
    jsonb_build_object('order_id',v_order.id,'method',v_payment.method::text,'replaced_previous',v_payment.receipt_path is not null));
end;
$$;
revoke all on function public.submit_payment_receipt(uuid,text) from public,anon;
grant execute on function public.submit_payment_receipt(uuid,text) to authenticated;

create or replace function public.guard_payment_collection_fields()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.order_id is distinct from old.order_id or new.method is distinct from old.method
     or new.amount is distinct from old.amount or new.currency is distinct from old.currency
     or new.exchange_rate_to_base is distinct from old.exchange_rate_to_base then
    raise exception 'Payment identity and amount are immutable' using errcode='42501';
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
create or replace function public.default_payment_collection_party()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  new.collection_party:=case when new.method='cash'::public.payment_method then 'merchant' else 'admin' end;
  return new;
end;
$$;
revoke all on function public.default_payment_collection_party() from public,anon,authenticated;
drop trigger if exists default_payment_collection_party on public.payments;
create trigger default_payment_collection_party
before insert on public.payments
for each row execute function public.default_payment_collection_party();
drop trigger if exists guard_payment_collection_fields on public.payments;
create trigger guard_payment_collection_fields
before update on public.payments
for each row execute function public.guard_payment_collection_fields();

create or replace function public.post_merchant_order_accrual(p_order_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  o public.orders%rowtype;
  p public.payments%rowtype;
  v_has_payment boolean:=false;
  v_rate numeric(7,4):=0;
  v_fixed numeric(12,2):=0;
  v_basis numeric(12,2);
  v_commission numeric(12,2);
  v_tax numeric(12,2):=0;
  v_delivery numeric(12,2):=0;
  v_service_fee numeric(12,2):=0;
  v_gross numeric(12,2);
  v_currency text;
  v_exchange_rate numeric(20,8);
  v_category uuid;
  v_include_tax boolean:=false;
  v_include_delivery boolean:=false;
  v_include_service_fee boolean:=false;
  v_effective_at timestamptz;
begin
  select * into o from public.orders where id=p_order_id;
  if not found or o.status<>'delivered' then return; end if;
  select * into p from public.payments where order_id=o.id;
  v_has_payment:=found;
  if o.payment_method<>'cash'::public.payment_method
     and (not v_has_payment or p.status<>'paid') then return; end if;
  v_effective_at:=coalesce(o.delivered_at,o.updated_at,o.created_at,now());

  select v.category_id,v.finance_include_tax,v.finance_include_delivery,v.finance_include_service_fee
  into v_category,v_include_tax,v_include_delivery,v_include_service_fee
  from public.vendors v where v.id=o.vendor_id;
  select r.rate_percent,r.fixed_fee into v_rate,v_fixed
  from public.commission_rules r
  where r.is_active and (r.vendor_id is null or r.vendor_id=o.vendor_id)
    and (r.category_id is null or r.category_id=v_category)
    and r.starts_at<=v_effective_at and (r.ends_at is null or r.ends_at>v_effective_at)
  order by (r.vendor_id is not null)::int desc,(r.category_id is not null)::int desc,r.starts_at desc
  limit 1;
  if not found then
    v_fixed:=0;
    select coalesce((s.value #>> '{}')::numeric,0) into v_rate
    from public.app_settings s where s.key='commissions.platform_rate';
    v_rate:=coalesce(v_rate,0);
  end if;

  v_basis:=greatest(0,o.subtotal-o.discount_amount);
  v_tax:=case when v_include_tax then greatest(0,o.tax_amount) else 0 end;
  v_delivery:=case when v_include_delivery then greatest(0,o.delivery_fee) else 0 end;
  v_service_fee:=case when v_include_service_fee then greatest(0,o.service_fee) else 0 end;
  v_gross:=round(v_basis+v_tax+v_delivery+v_service_fee,2);
  v_commission:=least(v_basis,round(v_basis*v_rate/100+v_fixed,2));
  v_currency:=coalesce(nullif(o.currency,''),'EGP');
  v_exchange_rate:=coalesce(o.exchange_rate_to_base,1);

  insert into public.merchant_ledger_entries(
    vendor_id,order_id,entry_type,gross_amount,commission_amount,net_amount,currency,
    commission_rate,commission_basis,order_value,tax_amount,delivery_amount,service_fee_amount,
    component_policy,payment_method,collection_party,reference,notes,effective_at,exchange_rate_to_base,idempotency_key
  )
  values(
    o.vendor_id,o.id,'order_accrual',v_gross,v_commission,v_gross-v_commission,v_currency,
    v_rate,v_basis,greatest(0,o.total_amount),v_tax,v_delivery,v_service_fee,
    jsonb_build_object('tax',v_include_tax,'delivery',v_include_delivery,'service_fee',v_include_service_fee),
    o.payment_method,case when o.payment_method='cash'::public.payment_method then coalesce(p.collection_party,'merchant') else 'admin' end,
    o.order_number,'Accrued on delivery after payment eligibility check',v_effective_at,v_exchange_rate,
    'order:'||o.id::text||':accrual'
  )
  on conflict do nothing;
end;
$$;
revoke all on function public.post_merchant_order_accrual(uuid) from public,anon,authenticated;

create or replace function public.post_merchant_order_distribution()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  p public.payments%rowtype;
  v_has_payment boolean:=false;
  v_amount numeric(12,2);
  v_party text;
  entry public.merchant_ledger_entries%rowtype;
begin
  if new.status='delivered' and old.status is distinct from new.status then
    perform public.post_merchant_order_accrual(new.id);
    select * into p from public.payments where order_id=new.id;
    v_has_payment:=found;
    if new.payment_method='cash'::public.payment_method then
      v_amount:=case when v_has_payment then p.amount else new.total_amount end;
      v_party:=case when v_has_payment then p.collection_party else 'merchant' end;
      if v_party='merchant' then
        insert into public.merchant_ledger_entries(
          vendor_id,order_id,entry_type,gross_amount,net_amount,currency,payment_method,collection_party,
          reference,notes,effective_at,exchange_rate_to_base,idempotency_key
        )
        values(
          new.vendor_id,new.id,'cash_due',v_amount,-v_amount,coalesce(nullif(new.currency,''),'EGP'),
          new.payment_method,'merchant',new.order_number,'COD collection obligation accrued on delivery',
          coalesce(new.delivered_at,now()),coalesce(new.exchange_rate_to_base,1),'order:'||new.id::text||':cash-due'
        )
        on conflict (idempotency_key) where idempotency_key is not null do nothing;
      end if;
    end if;
  elsif new.status='refunded' and old.status is distinct from new.status then
    for entry in
      select * from public.merchant_ledger_entries
      where order_id=new.id and entry_type in ('order_accrual','cash_due')
        and not exists(select 1 from public.merchant_ledger_entries r where r.reversal_of=merchant_ledger_entries.id)
      order by id
    loop
      insert into public.merchant_ledger_entries(
        vendor_id,order_id,entry_type,gross_amount,commission_amount,fee_amount,net_amount,currency,
        commission_rate,reference,notes,reversal_of,created_by,effective_at,exchange_rate_to_base,
        payment_method,collection_party,commission_basis,order_value,tax_amount,delivery_amount,service_fee_amount,
        component_policy,idempotency_key
      )
      values(
        entry.vendor_id,entry.order_id,'reversal',entry.gross_amount,entry.commission_amount,entry.fee_amount,
        -entry.net_amount,entry.currency,entry.commission_rate,'REV-'||entry.id::text,
        'Automatic reversal after order refund',entry.id,auth.uid(),now(),entry.exchange_rate_to_base,
        entry.payment_method,entry.collection_party,entry.commission_basis,entry.order_value,entry.tax_amount,
        entry.delivery_amount,entry.service_fee_amount,entry.component_policy,'reverse:'||entry.id::text
      )
      on conflict (idempotency_key) where idempotency_key is not null do nothing;
    end loop;
  end if;
  return new;
end;
$$;
revoke all on function public.post_merchant_order_distribution() from public,anon,authenticated;
drop trigger if exists accrue_merchant_order on public.orders;
drop trigger if exists post_merchant_order_distribution on public.orders;
create trigger post_merchant_order_distribution
after update of status on public.orders
for each row execute function public.post_merchant_order_distribution();

create or replace function public.post_merchant_payment_event()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  o public.orders%rowtype;
  v_net numeric(12,2):=0;
begin
  select * into o from public.orders where id=new.order_id;
  if not found then return new; end if;
  if new.status='paid' and old.status is distinct from new.status then
    if new.method='cash'::public.payment_method and new.collection_party='admin'
       and o.status='delivered' and exists(
         select 1 from public.merchant_ledger_entries e where e.order_id=o.id and e.entry_type='cash_due'
       ) then
      v_net:=new.amount;
    end if;
    insert into public.merchant_ledger_entries(
      vendor_id,order_id,entry_type,gross_amount,net_amount,currency,payment_method,collection_party,
      reference,notes,effective_at,exchange_rate_to_base,idempotency_key
    )
    values(
      o.vendor_id,o.id,'payment_collection',new.amount,v_net,new.currency,new.method,new.collection_party,
      coalesce(new.provider_reference,o.order_number),'Payment confirmed; collection party recorded',
      coalesce(new.collected_at,now()),coalesce(new.exchange_rate_to_base,1),'payment:'||new.id::text||':collection'
    )
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
    if o.status='delivered' and new.method<>'cash'::public.payment_method then
      perform public.post_merchant_order_accrual(o.id);
    end if;
  elsif new.status='refunded' and old.status is distinct from new.status then
    if new.method='cash'::public.payment_method then
      if new.refund_party='admin' and (
        new.collection_party='merchant' or exists(
          select 1 from public.merchant_ledger_entries e
          where e.order_id=o.id and e.entry_type='cash_due'
        )
      ) then
        v_net:=-new.amount;
      elsif new.collection_party='admin' and new.refund_party='merchant' and not exists(
        select 1 from public.merchant_ledger_entries e
        where e.order_id=o.id and e.entry_type='cash_due'
      ) then
        v_net:=new.amount;
      end if;
    end if;
    insert into public.merchant_ledger_entries(
      vendor_id,order_id,entry_type,gross_amount,net_amount,currency,payment_method,collection_party,
      refund_party,reference,notes,effective_at,exchange_rate_to_base,idempotency_key
    )
    values(
      o.vendor_id,o.id,'payment_refund',new.amount,v_net,new.currency,new.method,new.collection_party,new.refund_party,
      coalesce(new.raw_response->>'refund_reference',o.order_number),
      coalesce(new.raw_response->>'refund_reason','Refund recorded after external refund execution'),
      coalesce(new.refunded_at,now()),coalesce(new.exchange_rate_to_base,1),'payment:'||new.id::text||':refund'
    )
    on conflict (idempotency_key) where idempotency_key is not null do nothing;
  end if;
  return new;
end;
$$;
revoke all on function public.post_merchant_payment_event() from public,anon,authenticated;
drop trigger if exists post_merchant_payment_event on public.payments;
create trigger post_merchant_payment_event
after update of status on public.payments
for each row execute function public.post_merchant_payment_event();

drop function if exists public.review_payment_refund(uuid,text,text);
create or replace function public.review_payment_refund(
  p_payment_id uuid,p_reason text,p_refund_reference text,p_refund_party text
)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_reason text:=left(btrim(coalesce(p_reason,'')),500);
  v_reference text:=left(btrim(coalesce(p_refund_reference,'')),160);
  v_refund_party text:=coalesce(nullif(btrim(p_refund_party),''),'');
begin
  if public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Application owner access required' using errcode='42501';
  end if;
  if p_payment_id is null or v_reason='' or v_reference='' then
    raise exception 'Payment, refund reason and external refund reference are required' using errcode='22023';
  end if;
  select * into v_payment from public.payments where id=p_payment_id for update;
  if not found then raise exception 'Payment not found' using errcode='P0002'; end if;
  if v_payment.status<>'paid' then raise exception 'Only paid transactions can be refunded' using errcode='23514'; end if;
  if v_payment.method='cash'::public.payment_method and v_refund_party not in ('merchant','admin') then
    raise exception 'Select who actually refunded the cash payment' using errcode='22023';
  end if;
  if v_payment.method<>'cash'::public.payment_method and v_refund_party<>'admin' then
    raise exception 'Electronic payments must be refunded by the administration' using errcode='22023';
  end if;
  select * into v_order from public.orders where id=v_payment.order_id for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  if v_order.status not in ('delivered','cancelled') or v_order.payment_status<>'paid' then
    raise exception 'Only delivered or cancelled paid orders can be refunded' using errcode='23514';
  end if;
  perform set_config('matjark.payment_review_rpc','on',true);
  update public.payments
  set status='refunded',refunded_at=now(),refund_party=v_refund_party,
      raw_response=coalesce(raw_response,'{}'::jsonb)||jsonb_build_object(
        'refund_reason',v_reason,'refund_reference',v_reference,
        'refund_party',v_refund_party,'refund_recorded_by',auth.uid(),'refund_recorded_at',now()
      )
  where id=v_payment.id;
  update public.orders set status='refunded',payment_status='refunded' where id=v_order.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'payment_refund_recorded','payment',v_payment.id,
    jsonb_build_object('order_id',v_order.id,'reason',v_reason,'refund_reference',v_reference,
      'refund_party',v_refund_party,'amount',v_payment.amount));
end;
$$;
revoke all on function public.review_payment_refund(uuid,text,text,text) from public,anon;
grant execute on function public.review_payment_refund(uuid,text,text,text) to authenticated;

drop function if exists public.create_merchant_settlement(uuid,numeric,text,text);
create or replace function public.create_merchant_settlement(
  p_vendor_id uuid,p_amount numeric,p_method text,p_notes text default null,p_idempotency_key uuid default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_balance numeric(12,2);
  v_reserved numeric(12,2);
  v_id uuid;
  v_owner uuid;
  existing public.merchant_settlements%rowtype;
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_amount is null or p_amount<=0 or p_method is null or p_method not in ('bank_transfer','instapay','vodafone_cash','cash','other') then
    raise exception 'Invalid settlement details' using errcode='22023';
  end if;
  p_amount:=round(p_amount,2);
  select owner_id into v_owner from public.vendors where id=p_vendor_id and status='approved'::public.approval_status for update;
  if not found then raise exception 'Approved merchant not found' using errcode='P0002'; end if;
  if p_idempotency_key is not null then
    select * into existing from public.merchant_settlements where idempotency_key=p_idempotency_key;
    if found then
      if existing.vendor_id<>p_vendor_id or existing.amount<>p_amount or existing.method<>p_method then
        raise exception 'Idempotency key was reused with different settlement details' using errcode='23505';
      end if;
      return existing.id;
    end if;
  end if;
  select coalesce(sum(net_amount*exchange_rate_to_base),0) into v_balance
  from public.merchant_ledger_entries where vendor_id=p_vendor_id;
  select coalesce(sum(amount),0) into v_reserved
  from public.merchant_settlements where vendor_id=p_vendor_id and status='pending';
  if p_amount>v_balance-v_reserved then raise exception 'Settlement exceeds available balance' using errcode='22023'; end if;
  insert into public.merchant_settlements(vendor_id,amount,method,notes,created_by,idempotency_key)
  values(p_vendor_id,p_amount,p_method,left(p_notes,500),auth.uid(),p_idempotency_key)
  returning id into v_id;
  insert into public.notifications(user_id,title,body,data)
  values(v_owner,jsonb_build_object('ar','تسوية قيد الإعداد','en','Settlement being prepared'),
    jsonb_build_object('ar','بدأت الإدارة إعداد تسوية مالية لمتجرك.','en','The administration started preparing a settlement for your store.'),
    jsonb_build_object('href','/merchant/finances','settlement_id',v_id));
  return v_id;
end;
$$;
revoke all on function public.create_merchant_settlement(uuid,numeric,text,text,uuid) from public,anon;
grant execute on function public.create_merchant_settlement(uuid,numeric,text,text,uuid) to authenticated;

create or replace function public.confirm_merchant_settlement(p_settlement_id uuid,p_reference text,p_proof_path text default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  s public.merchant_settlements%rowtype;
  v_balance numeric(12,2);
  v_reserved numeric(12,2);
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if length(btrim(coalesce(p_reference,'')))<3 then raise exception 'Transfer reference is required' using errcode='22023'; end if;
  select * into s from public.merchant_settlements where id=p_settlement_id for update;
  if not found then raise exception 'Settlement not found' using errcode='P0002'; end if;
  if s.status='paid' then
    if s.transfer_reference=left(btrim(p_reference),160) then return true; end if;
    raise exception 'Settlement was already confirmed with a different reference' using errcode='23514';
  end if;
  if s.status<>'pending' then raise exception 'Pending settlement not found' using errcode='23514'; end if;
  perform 1 from public.vendors where id=s.vendor_id for update;
  select coalesce(sum(net_amount*exchange_rate_to_base),0) into v_balance
  from public.merchant_ledger_entries where vendor_id=s.vendor_id;
  select coalesce(sum(amount),0) into v_reserved
  from public.merchant_settlements where vendor_id=s.vendor_id and status='pending' and id<>s.id;
  if s.amount>v_balance-v_reserved then raise exception 'Insufficient available balance' using errcode='22023'; end if;
  insert into public.merchant_ledger_entries(
    vendor_id,settlement_id,entry_type,net_amount,currency,reference,notes,created_by,
    effective_at,idempotency_key
  )
  values(s.vendor_id,s.id,'payout',-s.amount,s.currency,left(btrim(p_reference),160),
    left(coalesce(s.notes,'Merchant settlement'),500),auth.uid(),now(),'settlement:'||s.id::text||':payout')
  on conflict (idempotency_key) where idempotency_key is not null do nothing;
  update public.merchant_settlements set status='paid',transfer_reference=left(btrim(p_reference),160),
    proof_path=nullif(left(p_proof_path,500),''),confirmed_by=auth.uid(),confirmed_at=now() where id=s.id;
  insert into public.notifications(user_id,title,body,data)
  select v.owner_id,jsonb_build_object('ar','تم تسجيل تسوية','en','Settlement recorded'),
    jsonb_build_object('ar','تم تسجيل تحويل تسوية لمتجرك.','en','A settlement transfer was recorded for your store.'),
    jsonb_build_object('href','/merchant/finances','settlement_id',s.id)
  from public.vendors v where v.id=s.vendor_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'merchant_settlement_confirmed','merchant_settlement',s.id,
    jsonb_build_object('vendor_id',s.vendor_id,'amount',s.amount,'reference',left(btrim(p_reference),160)));
  return true;
end;
$$;
revoke all on function public.confirm_merchant_settlement(uuid,text,text) from public,anon;
grant execute on function public.confirm_merchant_settlement(uuid,text,text) to authenticated;

drop function if exists public.record_admin_cod_receipt(uuid,numeric,text,text,uuid);
create or replace function public.record_admin_cod_receipt(
  p_vendor_id uuid,p_amount_base numeric,p_reference text,p_notes text,p_idempotency_key uuid
)
returns integer language plpgsql security definer set search_path='' as $$
declare
  v_available_base numeric(14,2);
  v_remaining_base numeric(14,2);
  v_allocated_base numeric(14,2);
  v_entry_count integer:=0;
  v_key_prefix text;
  v_existing_count integer;
  v_existing_base numeric(14,2);
  v_existing_reference_min text;
  v_existing_reference_max text;
  v_existing_vendor_match boolean;
  v_allocations jsonb:='[]'::jsonb;
  candidate record;
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_vendor_id is null or p_amount_base is null or p_amount_base<=0 or p_idempotency_key is null
     or length(btrim(coalesce(p_reference,'')))<3 then
    raise exception 'Merchant, positive receipt amount, idempotency key and reference are required' using errcode='22023';
  end if;
  p_amount_base:=round(p_amount_base,2);
  v_key_prefix:='admin-cod:'||p_idempotency_key::text||':';
  perform 1 from public.vendors v
  where v.id=p_vendor_id and v.status='approved'::public.approval_status
  for update;
  if not found then raise exception 'Approved merchant not found' using errcode='P0002'; end if;

  select count(*)::integer,coalesce(sum(e.gross_amount*e.exchange_rate_to_base),0),
    min(e.reference),max(e.reference),bool_and(e.vendor_id=p_vendor_id)
  into v_existing_count,v_existing_base,v_existing_reference_min,v_existing_reference_max,v_existing_vendor_match
  from public.merchant_ledger_entries e
  where e.idempotency_key='admin-cod:'||p_idempotency_key::text
     or e.idempotency_key like v_key_prefix||'%';
  if v_existing_count>0 then
    if not coalesce(v_existing_vendor_match,false)
       or round(v_existing_base,2)<>p_amount_base
       or v_existing_reference_min<>left(btrim(p_reference),160)
       or v_existing_reference_max<>left(btrim(p_reference),160) then
      raise exception 'Idempotency key was reused with different COD receipt details' using errcode='23505';
    end if;
    return v_existing_count;
  end if;

  perform p.id
  from public.payments p
  join public.orders o on o.id=p.order_id
  where o.vendor_id=p_vendor_id and o.status='delivered'
    and p.method='cash'::public.payment_method and p.status='paid' and p.collection_party='merchant'
  order by p.id
  for update of p,o;

  with received as (
    select e.order_id,sum(e.gross_amount*e.exchange_rate_to_base) as amount_base
    from public.merchant_ledger_entries e
    where e.vendor_id=p_vendor_id and e.entry_type='admin_cash_receipt'
    group by e.order_id
  )
  select coalesce(sum(greatest(0,round(p.amount*coalesce(p.exchange_rate_to_base,1)-coalesce(r.amount_base,0),2))),0)
  into v_available_base
  from public.payments p
  join public.orders o on o.id=p.order_id
  left join received r on r.order_id=o.id
  where o.vendor_id=p_vendor_id and o.status='delivered'
    and p.method='cash'::public.payment_method and p.status='paid' and p.collection_party='merchant';
  if p_amount_base>v_available_base then
    raise exception 'Receipt exceeds total outstanding merchant COD' using errcode='22023';
  end if;

  v_remaining_base:=p_amount_base;
  for candidate in
    select p.id as payment_id,o.id as order_id,o.order_number,p.amount,p.exchange_rate_to_base,
      greatest(0,round(p.amount*coalesce(p.exchange_rate_to_base,1)-coalesce(r.amount_base,0),2)) as remaining_base
    from public.payments p
    join public.orders o on o.id=p.order_id
    left join lateral (
      select sum(e.gross_amount*e.exchange_rate_to_base) as amount_base
      from public.merchant_ledger_entries e
      where e.order_id=o.id and e.entry_type='admin_cash_receipt'
    ) r on true
    where o.vendor_id=p_vendor_id and o.status='delivered'
      and p.method='cash'::public.payment_method and p.status='paid' and p.collection_party='merchant'
      and round(p.amount*coalesce(p.exchange_rate_to_base,1)-coalesce(r.amount_base,0),2)>0
    order by p.collected_at asc nulls last,o.created_at asc,p.id asc
  loop
    exit when v_remaining_base<=0;
    v_allocated_base:=least(v_remaining_base,candidate.remaining_base);
    insert into public.merchant_ledger_entries(
      vendor_id,order_id,entry_type,gross_amount,net_amount,currency,payment_method,collection_party,
      reference,notes,created_by,effective_at,exchange_rate_to_base,idempotency_key
    )
    values(
      p_vendor_id,candidate.order_id,'admin_cash_receipt',v_allocated_base,v_allocated_base,'EGP',
      'cash'::public.payment_method,'admin',left(btrim(p_reference),160),
      left(coalesce(nullif(btrim(p_notes),''),'Merchant COD remittance; allocated oldest due orders first'),500),
      auth.uid(),now(),1,v_key_prefix||candidate.order_id::text
    );
    v_entry_count:=v_entry_count+1;
    v_remaining_base:=round(v_remaining_base-v_allocated_base,2);
    v_allocations:=v_allocations||jsonb_build_array(jsonb_build_object(
      'order_id',candidate.order_id,'order_number',candidate.order_number,'amount_base',v_allocated_base
    ));
  end loop;
  if v_remaining_base<>0 then
    raise exception 'COD receipt could not be allocated exactly; no receipt was recorded' using errcode='22023';
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'admin_cod_cash_received','merchant_cod_receipt',p_idempotency_key,
    jsonb_build_object('vendor_id',p_vendor_id,'amount_base',p_amount_base,
      'reference',left(btrim(p_reference),160),'allocations',v_allocations));
  return v_entry_count;
end;
$$;
revoke all on function public.record_admin_cod_receipt(uuid,numeric,text,text,uuid) from public,anon;
grant execute on function public.record_admin_cod_receipt(uuid,numeric,text,text,uuid) to authenticated;

create or replace function public.get_admin_cod_receipt_summary(p_vendor_id uuid)
returns table(cod_due_base numeric,cod_received_base numeric)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_vendor_id is null or not exists(select 1 from public.vendors v where v.id=p_vendor_id) then
    raise exception 'Merchant not found' using errcode='P0002';
  end if;
  return query
  with receipts as (
    select e.order_id,sum(e.gross_amount*e.exchange_rate_to_base) as received_base
    from public.merchant_ledger_entries e
    where e.vendor_id=p_vendor_id and e.entry_type='admin_cash_receipt'
    group by e.order_id
  ), due as (
    select sum(greatest(0,round(p.amount*coalesce(p.exchange_rate_to_base,1)-coalesce(r.received_base,0),2))) as amount_base
    from public.payments p
    join public.orders o on o.id=p.order_id
    left join receipts r on r.order_id=o.id
    where o.vendor_id=p_vendor_id and o.status='delivered'
      and p.method='cash'::public.payment_method and p.status='paid' and p.collection_party='merchant'
  ), received_total as (
    select coalesce(sum(e.gross_amount*e.exchange_rate_to_base),0) as amount_base
    from public.merchant_ledger_entries e
    where e.vendor_id=p_vendor_id and e.entry_type='admin_cash_receipt'
  )
  select coalesce(due.amount_base,0),received_total.amount_base from due cross join received_total;
end;
$$;
revoke all on function public.get_admin_cod_receipt_summary(uuid) from public,anon;
grant execute on function public.get_admin_cod_receipt_summary(uuid) to authenticated;

create or replace function public.get_admin_cod_receipt_candidates(p_vendor_id uuid)
returns table(
  payment_id uuid,order_id uuid,order_number text,amount numeric,received_by_admin numeric,
  remaining numeric,currency text,collected_at timestamptz
)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_vendor_id is null or not exists(select 1 from public.vendors v where v.id=p_vendor_id) then
    raise exception 'Merchant not found' using errcode='P0002';
  end if;
  return query
  select p.id,o.id,o.order_number,p.amount,
    coalesce(sum(e.gross_amount) filter(where e.entry_type='admin_cash_receipt'),0),
    p.amount-coalesce(sum(e.gross_amount) filter(where e.entry_type='admin_cash_receipt'),0),
    p.currency,p.collected_at
  from public.payments p
  join public.orders o on o.id=p.order_id
  left join public.merchant_ledger_entries e on e.order_id=o.id and e.entry_type='admin_cash_receipt'
  where o.vendor_id=p_vendor_id and o.status<>'refunded'
    and p.method='cash'::public.payment_method and p.status='paid' and p.collection_party='merchant'
  group by p.id,o.id,o.order_number,p.amount,p.currency,p.collected_at
  having p.amount>coalesce(sum(e.gross_amount) filter(where e.entry_type='admin_cash_receipt'),0)
  order by p.collected_at desc nulls last,p.id desc limit 50;
end;
$$;
revoke all on function public.get_admin_cod_receipt_candidates(uuid) from public,anon;
grant execute on function public.get_admin_cod_receipt_candidates(uuid) to authenticated;

drop function if exists public.post_merchant_finance_correction(uuid,numeric,text,uuid);
create or replace function public.post_merchant_finance_correction(
  p_vendor_id uuid,p_amount numeric,p_notes text,p_reversal_of uuid default null,p_idempotency_key uuid default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_id uuid;
  v_balance numeric(12,2);
  v_reserved numeric(12,2);
  original public.merchant_ledger_entries%rowtype;
  v_kind text:='adjustment';
  v_key text;
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_vendor_id is null or p_amount=0 or p_amount is null or length(btrim(coalesce(p_notes,'')))<5 then
    raise exception 'A non-zero amount and audit note are required' using errcode='22023';
  end if;
  if p_idempotency_key is null then raise exception 'An idempotency key is required' using errcode='22023'; end if;
  p_amount:=round(p_amount,2);
  v_key:='correction:'||p_idempotency_key::text;
  select id,vendor_id,entry_type,net_amount,reversal_of into v_id,original.vendor_id,original.entry_type,original.net_amount,original.reversal_of
  from public.merchant_ledger_entries where idempotency_key=v_key;
  if found then
    if original.vendor_id<>p_vendor_id or
       (p_reversal_of is not null and original.reversal_of<>p_reversal_of) or
       (p_reversal_of is null and original.net_amount<>p_amount) then
      raise exception 'Idempotency key was reused with different correction details' using errcode='23505';
    end if;
    return v_id;
  end if;

  perform 1 from public.vendors where id=p_vendor_id for update;
  if not found then raise exception 'Merchant not found' using errcode='P0002'; end if;
  if p_reversal_of is not null then
    select * into original from public.merchant_ledger_entries
    where id=p_reversal_of and vendor_id=p_vendor_id for update;
    if not found then raise exception 'Original ledger entry not found' using errcode='P0002'; end if;
    if exists(select 1 from public.merchant_ledger_entries where reversal_of=p_reversal_of) then
      raise exception 'Entry already reversed' using errcode='23505';
    end if;
    p_amount:=-original.net_amount;
    v_kind:='reversal';
  end if;
  select coalesce(sum(net_amount*exchange_rate_to_base),0) into v_balance
  from public.merchant_ledger_entries where vendor_id=p_vendor_id;
  select coalesce(sum(amount),0) into v_reserved
  from public.merchant_settlements where vendor_id=p_vendor_id and status='pending';
  if v_balance+p_amount<v_reserved then raise exception 'Correction would overdraw reserved merchant balance' using errcode='22023'; end if;
  insert into public.merchant_ledger_entries(
    vendor_id,entry_type,net_amount,currency,reference,notes,reversal_of,created_by,effective_at,idempotency_key
  )
  values(p_vendor_id,v_kind,round(p_amount,2),'EGP',
    case when v_kind='reversal' then 'REV-'||p_reversal_of::text else 'ADJ-'||p_idempotency_key::text end,
    left(btrim(p_notes),500),p_reversal_of,auth.uid(),now(),v_key)
  returning id into v_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'merchant_ledger_correction','merchant_ledger_entry',v_id,
    jsonb_build_object('vendor_id',p_vendor_id,'amount',p_amount,'reversal_of',p_reversal_of,'notes',left(p_notes,500)));
  return v_id;
end;
$$;
revoke all on function public.post_merchant_finance_correction(uuid,numeric,text,uuid,uuid) from public,anon;
grant execute on function public.post_merchant_finance_correction(uuid,numeric,text,uuid,uuid) to authenticated;

create or replace function public.set_vendor_finance_components(
  p_vendor_id uuid,p_include_tax boolean,p_include_delivery boolean,p_include_service_fee boolean
)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_vendor_id is null then raise exception 'Merchant is required' using errcode='22023'; end if;
  update public.vendors set finance_include_tax=coalesce(p_include_tax,false),
    finance_include_delivery=coalesce(p_include_delivery,false),
    finance_include_service_fee=coalesce(p_include_service_fee,false)
  where id=p_vendor_id;
  if not found then raise exception 'Merchant not found' using errcode='P0002'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'merchant_finance_components_updated','vendor',p_vendor_id,
    jsonb_build_object('tax',coalesce(p_include_tax,false),'delivery',coalesce(p_include_delivery,false),
      'service_fee',coalesce(p_include_service_fee,false)));
  return true;
end;
$$;
revoke all on function public.set_vendor_finance_components(uuid,boolean,boolean,boolean) from public,anon;
grant execute on function public.set_vendor_finance_components(uuid,boolean,boolean,boolean) to authenticated;

drop function if exists public.get_merchant_finance_summary(uuid);
create or replace function public.get_merchant_finance_summary(p_vendor_id uuid)
returns table(
  gross_sales numeric,commission_total numeric,fees_total numeric,paid_out numeric,
  reserved numeric,balance numeric,available numeric
)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Merchant scope required' using errcode='42501'; end if;
  return query
  select
    coalesce(sum(case when e.entry_type='order_accrual' then e.gross_amount*e.exchange_rate_to_base
      when e.entry_type='reversal' and original.entry_type='order_accrual' then -e.gross_amount*e.exchange_rate_to_base else 0 end),0),
    coalesce(sum(case when e.entry_type='order_accrual' then e.commission_amount*e.exchange_rate_to_base
      when e.entry_type='reversal' and original.entry_type='order_accrual' then -e.commission_amount*e.exchange_rate_to_base else 0 end),0),
    coalesce(sum(case
      when e.entry_type in ('order_accrual','commission') then e.fee_amount
      when e.entry_type='reversal' and original.entry_type in ('order_accrual','commission') then -e.fee_amount
      else 0 end*e.exchange_rate_to_base),0),
    coalesce(-sum(e.net_amount*e.exchange_rate_to_base) filter(where e.entry_type='payout'),0),
    coalesce((select sum(s.amount) from public.merchant_settlements s where s.vendor_id=p_vendor_id and s.status='pending'),0),
    coalesce(sum(e.net_amount*e.exchange_rate_to_base),0),
    coalesce(sum(e.net_amount*e.exchange_rate_to_base),0)-
      coalesce((select sum(s.amount) from public.merchant_settlements s where s.vendor_id=p_vendor_id and s.status='pending'),0)
  from public.merchant_ledger_entries e
  left join public.merchant_ledger_entries original on original.id=e.reversal_of
  where e.vendor_id=p_vendor_id;
end;
$$;
revoke all on function public.get_merchant_finance_summary(uuid) from public,anon;
grant execute on function public.get_merchant_finance_summary(uuid) to authenticated;

drop function if exists public.get_admin_merchant_finance_balances();
create or replace function public.get_admin_merchant_finance_balances()
returns table(vendor_id uuid,balance numeric,reserved numeric,available numeric)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  return query
  with ledger as (
    select e.vendor_id,sum(e.net_amount*e.exchange_rate_to_base) as balance
    from public.merchant_ledger_entries e group by e.vendor_id
  ), reserved as (
    select s.vendor_id,sum(s.amount) as amount from public.merchant_settlements s
    where s.status='pending' group by s.vendor_id
  )
  select v.id,coalesce(l.balance,0),coalesce(r.amount,0),coalesce(l.balance,0)-coalesce(r.amount,0)
  from public.vendors v left join ledger l on l.vendor_id=v.id left join reserved r on r.vendor_id=v.id
  where v.status='approved'::public.approval_status order by v.business_name;
end;
$$;
revoke all on function public.get_admin_merchant_finance_balances() from public,anon;
grant execute on function public.get_admin_merchant_finance_balances() to authenticated;

create or replace function public.get_admin_merchant_finance_accounts(p_from timestamptz default null,p_to timestamptz default null)
returns table(
  vendor_id uuid,business_name text,include_tax boolean,include_delivery boolean,include_service_fee boolean,
  gross_sales numeric,order_value numeric,period_order_value numeric,period_collected_order_value numeric,
  period_sales numeric,cash_due numeric,merchant_cash_collected numeric,
  admin_instapay numeric,admin_vodafone_cash numeric,admin_cash_received numeric,
  platform_commission numeric,merchant_balance numeric,paid_out numeric,reserved numeric,
  merchant_owes_admin numeric,refunds numeric
)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_from is not null and p_to is not null and p_to<=p_from then raise exception 'Invalid report period' using errcode='22023'; end if;
  return query
  with ledger_all as (
    select e.vendor_id,
      sum(case when e.entry_type='order_accrual' then e.gross_amount*e.exchange_rate_to_base
        when e.entry_type='reversal' and source.entry_type='order_accrual' then -e.gross_amount*e.exchange_rate_to_base else 0 end) as gross_sales,
      sum(case when e.entry_type='order_accrual' then coalesce(nullif(e.order_value,0),o.total_amount,0)*e.exchange_rate_to_base
        when e.entry_type='reversal' and source.entry_type='order_accrual' then -coalesce(nullif(e.order_value,0),o.total_amount,0)*e.exchange_rate_to_base else 0 end) as order_value,
      sum(case when e.entry_type='order_accrual' then e.commission_amount*e.exchange_rate_to_base
        when e.entry_type='reversal' and source.entry_type='order_accrual' then -e.commission_amount*e.exchange_rate_to_base else 0 end) as commission,
      sum(e.net_amount*e.exchange_rate_to_base) as balance,
      sum(case when e.entry_type='payout' then -e.net_amount*e.exchange_rate_to_base else 0 end) as paid_out,
      sum(case when e.entry_type='payment_refund' then e.gross_amount*e.exchange_rate_to_base else 0 end) as refunds
    from public.merchant_ledger_entries e
    left join public.merchant_ledger_entries source on source.id=e.reversal_of
    left join public.orders o on o.id=coalesce(e.order_id,source.order_id)
    group by e.vendor_id
  ), ledger_period as (
    select e.vendor_id,
      sum(case when e.entry_type='order_accrual' then e.gross_amount*e.exchange_rate_to_base
        when e.entry_type='reversal' and source.entry_type='order_accrual' then -e.gross_amount*e.exchange_rate_to_base else 0 end) as period_sales,
      sum(case when e.entry_type='order_accrual' then coalesce(nullif(e.order_value,0),o.total_amount,0)*e.exchange_rate_to_base
        when e.entry_type='reversal' and source.entry_type='order_accrual' then -coalesce(nullif(e.order_value,0),o.total_amount,0)*e.exchange_rate_to_base else 0 end) as period_order_value,
      sum(case when e.entry_type='payment_collection' then e.gross_amount*e.exchange_rate_to_base else 0 end) as period_collected_order_value,
      sum(case when e.entry_type='payment_collection' and e.payment_method='cash'::public.payment_method
        and e.collection_party='merchant' then e.gross_amount*e.exchange_rate_to_base else 0 end) as merchant_cash,
      sum(case when e.entry_type='payment_collection' and e.payment_method='instapay'::public.payment_method
        and e.collection_party='admin' then e.gross_amount*e.exchange_rate_to_base else 0 end) as instapay,
      sum(case when e.entry_type='payment_collection' and e.payment_method='vodafone_cash'::public.payment_method
        and e.collection_party='admin' then e.gross_amount*e.exchange_rate_to_base else 0 end) as vodafone,
      sum(case
        when e.entry_type='payment_collection' and e.payment_method='cash'::public.payment_method
          and e.collection_party='admin' then e.gross_amount*e.exchange_rate_to_base
        when e.entry_type='admin_cash_receipt' then e.gross_amount*e.exchange_rate_to_base
        else 0 end) as admin_cash,
      sum(case when e.entry_type='order_accrual' then e.commission_amount*e.exchange_rate_to_base
        when e.entry_type='reversal' and source.entry_type='order_accrual' then -e.commission_amount*e.exchange_rate_to_base else 0 end) as commission,
      sum(case when e.entry_type='payout' then -e.net_amount*e.exchange_rate_to_base else 0 end) as paid_out
    from public.merchant_ledger_entries e
    left join public.merchant_ledger_entries source on source.id=e.reversal_of
    left join public.orders o on o.id=coalesce(e.order_id,source.order_id)
    where (p_from is null or e.effective_at>=p_from) and (p_to is null or e.effective_at<p_to)
    group by e.vendor_id
  ), cash_due_rows as (
    select o.vendor_id,sum(p.amount*coalesce(p.exchange_rate_to_base,1)) as amount
    from public.orders o join public.payments p on p.order_id=o.id
    where o.status='delivered' and o.payment_method='cash'::public.payment_method
      and p.status='pending'
      and (p_from is null or o.delivered_at>=p_from) and (p_to is null or o.delivered_at<p_to)
    group by o.vendor_id
  ), merchant_collections as (
    select o.vendor_id,sum(p.amount*coalesce(p.exchange_rate_to_base,1)) as amount
    from public.orders o join public.payments p on p.order_id=o.id
    where p.status in ('paid','refunded') and p.method='cash'::public.payment_method and p.collection_party='merchant'
      and p.collected_at is not null
      and (p_from is null or p.collected_at>=p_from) and (p_to is null or p.collected_at<p_to)
    group by o.vendor_id
  ), reserved as (
    select s.vendor_id,sum(s.amount) as amount from public.merchant_settlements s
    where s.status='pending' group by s.vendor_id
  )
  select v.id,v.business_name,v.finance_include_tax,v.finance_include_delivery,v.finance_include_service_fee,
    coalesce(a.gross_sales,0),coalesce(a.order_value,0),coalesce(d.period_order_value,0),
    coalesce(d.period_collected_order_value,0),coalesce(d.period_sales,0),coalesce(cd.amount,0),coalesce(mc.amount,0),
    coalesce(d.instapay,0),coalesce(d.vodafone,0),coalesce(d.admin_cash,0),
    coalesce(d.commission,0),coalesce(a.balance,0),coalesce(d.paid_out,0),coalesce(r.amount,0),
    greatest(0,-coalesce(a.balance,0)),coalesce(a.refunds,0)
  from public.vendors v
  left join ledger_all a on a.vendor_id=v.id
  left join ledger_period d on d.vendor_id=v.id
  left join cash_due_rows cd on cd.vendor_id=v.id
  left join merchant_collections mc on mc.vendor_id=v.id
  left join reserved r on r.vendor_id=v.id
  where v.status='approved'::public.approval_status
  order by v.business_name;
end;
$$;
revoke all on function public.get_admin_merchant_finance_accounts(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_merchant_finance_accounts(timestamptz,timestamptz) to authenticated;

create or replace function public.get_merchant_finance_statement(
  p_vendor_id uuid,p_from timestamptz default null,p_to timestamptz default null,
  p_page integer default 1,p_page_size integer default 50
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_page integer:=greatest(1,least(coalesce(p_page,1),100000));
  v_size integer:=greatest(1,least(coalesce(p_page_size,50),100));
  v_total bigint;
  v_rows jsonb;
  v_opening numeric;
  v_period numeric;
begin
  if not (public.has_staff_permission('settlements.manage') or public.owns_vendor(p_vendor_id)) then
    raise exception 'Merchant finance scope required' using errcode='42501';
  end if;
  if p_vendor_id is null or (p_from is not null and p_to is not null and p_to<=p_from) then
    raise exception 'Invalid merchant finance report request' using errcode='22023';
  end if;
  select coalesce(sum(e.net_amount*e.exchange_rate_to_base),0) into v_opening
  from public.merchant_ledger_entries e where e.vendor_id=p_vendor_id and p_from is not null and e.effective_at<p_from;
  select coalesce(sum(e.net_amount*e.exchange_rate_to_base),0) into v_period
  from public.merchant_ledger_entries e where e.vendor_id=p_vendor_id
    and (p_from is null or e.effective_at>=p_from) and (p_to is null or e.effective_at<p_to);
  select count(*) into v_total from public.merchant_ledger_entries e where e.vendor_id=p_vendor_id
    and (p_from is null or e.effective_at>=p_from) and (p_to is null or e.effective_at<p_to);
  select coalesce(jsonb_agg(to_jsonb(page_rows) order by page_rows.effective_at desc,page_rows.id desc),'[]'::jsonb)
  into v_rows
  from (
    select e.id,e.order_id,o.order_number,e.settlement_id,s.status as settlement_status,
      s.method as settlement_method,e.entry_type,e.payment_method::text as payment_method,
      e.collection_party,e.gross_amount*e.exchange_rate_to_base as amount_base,
      e.refund_party,
      e.commission_amount*e.exchange_rate_to_base as commission_base,
      e.net_amount*e.exchange_rate_to_base as net_base,e.currency,e.reference,e.notes,
      e.effective_at,e.component_policy,e.commission_basis*e.exchange_rate_to_base as commission_basis_base,
      case when e.entry_type in ('order_accrual','reversal')
        then coalesce(nullif(e.order_value,0),o.total_amount,0)*e.exchange_rate_to_base else 0 end as order_value_base,
      e.tax_amount*e.exchange_rate_to_base as tax_base,e.delivery_amount*e.exchange_rate_to_base as delivery_base,
      e.service_fee_amount*e.exchange_rate_to_base as service_fee_base,
      p.status::text as payment_status,
      case when e.entry_type='cash_due' then 'تحصيل نقدي مطلوب من التاجر'
        when e.entry_type='payment_collection' then 'تحصيل مؤكد'
        when e.entry_type='payment_refund' then 'استرداد مسجل'
        when e.entry_type='admin_cash_receipt' then 'استلام الإدارة لمبلغ نقدي'
        when e.entry_type='order_accrual' then 'استحقاق طلب'
        when e.entry_type='payout' then 'تسوية مصروفة'
        when e.entry_type='reversal' then 'قيد عكسي'
        when e.entry_type='adjustment' then 'تعديل موثق'
        else e.entry_type end as display_type
    from public.merchant_ledger_entries e
    left join public.orders o on o.id=e.order_id
    left join public.merchant_settlements s on s.id=e.settlement_id
    left join public.payments p on p.order_id=e.order_id
    where e.vendor_id=p_vendor_id
      and (p_from is null or e.effective_at>=p_from) and (p_to is null or e.effective_at<p_to)
    order by e.effective_at desc,e.id desc limit v_size offset (v_page-1)*v_size
  ) page_rows;
  return jsonb_build_object(
    'vendor_id',p_vendor_id,'opening_balance',v_opening,'period_change',v_period,
    'closing_balance',v_opening+v_period,'total_count',v_total,
    'page',v_page,'page_size',v_size,'items',v_rows
  );
end;
$$;
revoke all on function public.get_merchant_finance_statement(uuid,timestamptz,timestamptz,integer,integer) from public,anon;
grant execute on function public.get_merchant_finance_statement(uuid,timestamptz,timestamptz,integer,integer) to authenticated;

create or replace function public.get_merchant_finance_period_summary(
  p_vendor_id uuid,p_from timestamptz default null,p_to timestamptz default null
)
returns table(
  period_order_value numeric,period_collected_order_value numeric,
  period_sales numeric,period_commission numeric,cash_due numeric,merchant_cash_collected numeric,
  admin_instapay numeric,admin_vodafone_cash numeric,admin_cash_received numeric,refunds numeric
)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.owns_vendor(p_vendor_id) then raise exception 'Merchant scope required' using errcode='42501'; end if;
  if p_from is not null and p_to is not null and p_to<=p_from then raise exception 'Invalid report period' using errcode='22023'; end if;
  return query
  with selected as (
    select e.*,source.entry_type as reversed_type,
      coalesce(nullif(e.order_value,0),o.total_amount,0) as order_value_snapshot
    from public.merchant_ledger_entries e
    left join public.merchant_ledger_entries source on source.id=e.reversal_of
    left join public.orders o on o.id=coalesce(e.order_id,source.order_id)
    where e.vendor_id=p_vendor_id and (p_from is null or e.effective_at>=p_from)
      and (p_to is null or e.effective_at<p_to)
  ), summary as (
    select
      sum(case when entry_type='order_accrual' then order_value_snapshot*exchange_rate_to_base
        when entry_type='reversal' and reversed_type='order_accrual' then -order_value_snapshot*exchange_rate_to_base else 0 end) as period_order_value,
      sum(case when entry_type='payment_collection' then gross_amount*exchange_rate_to_base else 0 end) as period_collected_order_value,
      sum(case when entry_type='order_accrual' then gross_amount*exchange_rate_to_base
        when entry_type='reversal' and reversed_type='order_accrual' then -gross_amount*exchange_rate_to_base else 0 end) as period_sales,
      sum(case when entry_type='order_accrual' then commission_amount*exchange_rate_to_base
        when entry_type='reversal' and reversed_type='order_accrual' then -commission_amount*exchange_rate_to_base else 0 end) as period_commission,
      sum(case when entry_type='payment_collection' and payment_method='cash'::public.payment_method
        and collection_party='merchant' then gross_amount*exchange_rate_to_base else 0 end) as merchant_cash,
      sum(case when entry_type='payment_collection' and payment_method='instapay'::public.payment_method
        and collection_party='admin' then gross_amount*exchange_rate_to_base else 0 end) as instapay,
      sum(case when entry_type='payment_collection' and payment_method='vodafone_cash'::public.payment_method
        and collection_party='admin' then gross_amount*exchange_rate_to_base else 0 end) as vodafone,
      sum(case when entry_type='payment_collection' and payment_method='cash'::public.payment_method
        and collection_party='admin' then gross_amount*exchange_rate_to_base
        when entry_type='admin_cash_receipt' then gross_amount*exchange_rate_to_base
      else 0 end) as admin_cash,
      sum(case when entry_type='payment_refund' then gross_amount*exchange_rate_to_base else 0 end) as refunds
    from selected
  ), due as (
    select coalesce(sum(p.amount*coalesce(p.exchange_rate_to_base,1)),0) as amount
    from public.orders o join public.payments p on p.order_id=o.id
    where o.vendor_id=p_vendor_id and o.status='delivered' and o.payment_method='cash'::public.payment_method
      and p.status='pending' and (p_from is null or o.delivered_at>=p_from)
      and (p_to is null or o.delivered_at<p_to)
  )
  select coalesce(s.period_order_value,0),coalesce(s.period_collected_order_value,0),
    coalesce(s.period_sales,0),coalesce(s.period_commission,0),coalesce(d.amount,0),
    coalesce(s.merchant_cash,0),coalesce(s.instapay,0),coalesce(s.vodafone,0),
    coalesce(s.admin_cash,0),coalesce(s.refunds,0)
  from summary s cross join due d;
end;
$$;
revoke all on function public.get_merchant_finance_period_summary(uuid,timestamptz,timestamptz) from public,anon;
grant execute on function public.get_merchant_finance_period_summary(uuid,timestamptz,timestamptz) to authenticated;

create or replace function public.get_admin_merchant_finance_statement(
  p_vendor_id uuid,p_from timestamptz default null,p_to timestamptz default null,
  p_page integer default 1,p_page_size integer default 50
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then
    raise exception 'Settlement permission required' using errcode='42501';
  end if;
  return public.get_merchant_finance_statement(p_vendor_id,p_from,p_to,p_page,p_page_size);
end;
$$;
revoke all on function public.get_admin_merchant_finance_statement(uuid,timestamptz,timestamptz,integer,integer) from public,anon;
grant execute on function public.get_admin_merchant_finance_statement(uuid,timestamptz,timestamptz,integer,integer) to authenticated;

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
    select p.id,p.order_id,o.order_number,o.status::text as order_status,p.method::text as method,
      p.status::text as status,p.collection_party,p.amount,p.currency,p.provider_reference,p.receipt_path,
      p.receipt_submitted_at,p.collected_at,p.refunded_at,p.refund_party,
      jsonb_strip_nulls(jsonb_build_object('review_note',p.raw_response->'review_note',
        'refund_reason',p.raw_response->'refund_reason','refund_reference',p.raw_response->'refund_reference')) as raw_response,
      p.created_at
    from public.payments p join public.orders o on o.id=p.order_id
    where p_status='all' or p.status::text=p_status
    order by p.created_at desc
    limit v_size offset (v_page-1)*v_size
  ) page_rows;
  return jsonb_build_object('total_count',v_total,'items',v_items);
end;
$$;
revoke all on function public.get_admin_payments_page(text,integer,integer) from public,anon;
grant execute on function public.get_admin_payments_page(text,integer,integer) to authenticated;

select pg_notify('pgrst','reload schema');
