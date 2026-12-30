-- Apply follow-up changes to an already-applied 0083 migration.
alter table public.payments
  add column if not exists refund_party text;

alter table public.payments
  drop constraint if exists payments_refund_party_check;
alter table public.payments
  add constraint payments_refund_party_check
  check (refund_party is null or refund_party in ('merchant','admin'));

alter table public.merchant_ledger_entries
  add column if not exists refund_party text;
alter table public.merchant_ledger_entries
  drop constraint if exists merchant_ledger_refund_party_check;
alter table public.merchant_ledger_entries
  add constraint merchant_ledger_refund_party_check
  check (refund_party is null or refund_party in ('merchant','admin'));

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

drop function if exists public.review_payment_refund(uuid,text,text);
drop function if exists public.review_payment_refund(uuid,text,text,text);
create function public.review_payment_refund(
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

drop function if exists public.record_admin_cod_receipt(uuid,numeric,text,text,uuid);
create function public.record_admin_cod_receipt(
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
      e.collection_party,e.gross_amount*e.exchange_rate_to_base as amount_base,e.refund_party,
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
