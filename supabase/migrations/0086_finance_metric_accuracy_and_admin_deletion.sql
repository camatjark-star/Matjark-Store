drop function if exists public.get_admin_vendor_summary();
create function public.get_admin_vendor_summary()
returns table(
  vendor_id uuid,
  product_count bigint,
  order_count bigint,
  delivered_order_count bigint,
  delivered_sales numeric
)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('stores.manage') then
    raise exception 'Store management permission required' using errcode='42501';
  end if;

  return query
  with product_counts as (
    select p.vendor_id,count(*) as product_count
    from public.products p
    group by p.vendor_id
  ), order_totals as (
    select o.vendor_id,count(*) as order_count,
      count(*) filter(where o.status='delivered') as delivered_order_count,
      coalesce(sum(o.total_amount*o.exchange_rate_to_base)
        filter(where o.status='delivered'),0) as delivered_sales
    from public.orders o
    group by o.vendor_id
  )
  select v.id,coalesce(p.product_count,0),coalesce(o.order_count,0),
    coalesce(o.delivered_order_count,0),coalesce(o.delivered_sales,0)
  from public.vendors v
  left join product_counts p on p.vendor_id=v.id
  left join order_totals o on o.vendor_id=v.id
  order by v.created_at desc;
end;
$$;
revoke all on function public.get_admin_vendor_summary() from public,anon;
grant execute on function public.get_admin_vendor_summary() to authenticated;

drop function if exists public.get_merchant_finance_summary(uuid);
create function public.get_merchant_finance_summary(p_vendor_id uuid)
returns table(
  gross_sales numeric,commission_total numeric,fees_total numeric,paid_out numeric,
  reserved numeric,balance numeric,available numeric
)
language plpgsql stable security definer set search_path='' as $$
declare
  v_reserved numeric;
  v_balance numeric;
begin
  if not public.owns_vendor(p_vendor_id) then
    raise exception 'Merchant scope required' using errcode='42501';
  end if;

  select coalesce(sum(s.amount*s.exchange_rate_to_base),0)
  into v_reserved
  from public.merchant_settlements s
  where s.vendor_id=p_vendor_id and s.status='pending';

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
    coalesce(sum(e.net_amount*e.exchange_rate_to_base),0)
  into gross_sales,commission_total,fees_total,paid_out,v_balance
  from public.merchant_ledger_entries e
  left join public.merchant_ledger_entries original on original.id=e.reversal_of
  where e.vendor_id=p_vendor_id;

  reserved:=v_reserved;
  balance:=v_balance;
  available:=greatest(0,v_balance-v_reserved);
  return next;
end;
$$;
revoke all on function public.get_merchant_finance_summary(uuid) from public,anon;
grant execute on function public.get_merchant_finance_summary(uuid) to authenticated;

drop function if exists public.get_admin_merchant_finance_balances();
create function public.get_admin_merchant_finance_balances()
returns table(vendor_id uuid,balance numeric,reserved numeric,available numeric)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.has_staff_permission('settlements.manage') then
    raise exception 'Settlement permission required' using errcode='42501';
  end if;

  return query
  with ledger as (
    select e.vendor_id,sum(e.net_amount*e.exchange_rate_to_base) as balance
    from public.merchant_ledger_entries e group by e.vendor_id
  ), reserved as (
    select s.vendor_id,sum(s.amount*s.exchange_rate_to_base) as amount
    from public.merchant_settlements s
    where s.status='pending' group by s.vendor_id
  )
  select v.id,coalesce(l.balance,0),coalesce(r.amount,0),
    greatest(0,coalesce(l.balance,0)-coalesce(r.amount,0))
  from public.vendors v
  left join ledger l on l.vendor_id=v.id
  left join reserved r on r.vendor_id=v.id
  order by v.business_name;
end;
$$;
revoke all on function public.get_admin_merchant_finance_balances() from public,anon;
grant execute on function public.get_admin_merchant_finance_balances() to authenticated;

drop function if exists public.get_admin_merchant_finance_accounts(timestamptz,timestamptz);
create function public.get_admin_merchant_finance_accounts(
  p_from timestamptz default null,p_to timestamptz default null
)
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
  if not public.has_staff_permission('settlements.manage') then
    raise exception 'Settlement permission required' using errcode='42501';
  end if;
  if p_from is not null and p_to is not null and p_to<=p_from then
    raise exception 'Invalid report period' using errcode='22023';
  end if;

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
      and p.status in ('pending','failed')
      and (p_from is null or o.delivered_at>=p_from) and (p_to is null or o.delivered_at<p_to)
    group by o.vendor_id
  ), merchant_collections as (
    select o.vendor_id,sum(p.amount*coalesce(p.exchange_rate_to_base,1)) as amount
    from public.orders o join public.payments p on p.order_id=o.id
    where p.status in ('paid','refunded') and p.method='cash'::public.payment_method
      and p.collection_party='merchant' and p.collected_at is not null
      and (p_from is null or p.collected_at>=p_from) and (p_to is null or p.collected_at<p_to)
    group by o.vendor_id
  ), reserved as (
    select s.vendor_id,sum(s.amount*s.exchange_rate_to_base) as amount
    from public.merchant_settlements s where s.status='pending' group by s.vendor_id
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
  order by v.business_name;
end;
$$;
revoke all on function public.get_admin_merchant_finance_accounts(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_admin_merchant_finance_accounts(timestamptz,timestamptz) to authenticated;

drop function if exists public.get_merchant_finance_period_summary(uuid,timestamptz,timestamptz);
create function public.get_merchant_finance_period_summary(
  p_vendor_id uuid,p_from timestamptz default null,p_to timestamptz default null
)
returns table(
  period_order_value numeric,period_collected_order_value numeric,
  period_sales numeric,period_commission numeric,cash_due numeric,merchant_cash_collected numeric,
  admin_instapay numeric,admin_vodafone_cash numeric,admin_cash_received numeric,refunds numeric
)
language plpgsql stable security definer set search_path='' as $$
begin
  if not public.owns_vendor(p_vendor_id) then
    raise exception 'Merchant scope required' using errcode='42501';
  end if;
  if p_from is not null and p_to is not null and p_to<=p_from then
    raise exception 'Invalid report period' using errcode='22023';
  end if;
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
    where o.vendor_id=p_vendor_id and o.status='delivered'
      and o.payment_method='cash'::public.payment_method and p.status in ('pending','failed')
      and (p_from is null or o.delivered_at>=p_from)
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

create or replace function public.admin_delete_order(p_order_id uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_order public.orders%rowtype;
  v_receipt_paths text[];
  v_payment_ids uuid[];
begin
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_order_id is null then raise exception 'Order id is required' using errcode='22023'; end if;

  select * into v_order from public.orders where id=p_order_id for update;
  if not found then return jsonb_build_object('status','missing'); end if;

  perform p.id from public.payments p where p.order_id=v_order.id order by p.id for update;
  if exists(select 1 from public.payments p where p.order_id=v_order.id and p.status not in ('pending','failed')) then
    return jsonb_build_object('status','financial');
  end if;
  if exists(select 1 from public.merchant_ledger_entries e where e.order_id=v_order.id)
     or exists(select 1 from public.merchant_settlements s join public.merchant_ledger_entries e on e.settlement_id=s.id where e.order_id=v_order.id)
     or exists(select 1 from public.invoices i where i.order_id=v_order.id and i.pdf_url is not null)
     or exists(select 1 from public.order_status_history h where h.order_id=v_order.id)
     or exists(select 1 from public.support_tickets t where t.order_id=v_order.id)
     or exists(select 1 from public.wallet_transactions w where w.order_id=v_order.id)
     or exists(select 1 from public.merchant_ledger_backfill_candidates b where b.order_id=v_order.id)
     or exists(select 1 from public.payments p where p.order_id=v_order.id and p.receipt_path is not null) then
    return jsonb_build_object('status','linked');
  end if;
  if v_order.parent_order_id is not null then
    perform po.id from public.parent_orders po where po.id=v_order.parent_order_id for update;
    if exists(select 1 from public.coupon_usages cu where cu.parent_order_id=v_order.parent_order_id) then
      return jsonb_build_object('status','linked');
    end if;
  end if;

  select coalesce(array_agg(p.receipt_path) filter(where p.receipt_path is not null),'{}'::text[]),
    coalesce(array_agg(p.id),'{}'::uuid[])
  into v_receipt_paths,v_payment_ids
  from public.payments p where p.order_id=v_order.id;

  begin
    delete from public.payments where order_id=v_order.id;
    delete from public.invoices where order_id=v_order.id and pdf_url is null;
    delete from public.orders where id=v_order.id;
    if v_order.parent_order_id is not null
       and not exists(select 1 from public.orders o where o.parent_order_id=v_order.parent_order_id) then
      delete from public.parent_orders where id=v_order.parent_order_id;
    end if;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'admin_order_deleted','order',v_order.id,
      jsonb_build_object('order_number',v_order.order_number,'vendor_id',v_order.vendor_id,
        'deleted_payment_ids',v_payment_ids));
  exception when foreign_key_violation then
    return jsonb_build_object('status','linked');
  end;
  return jsonb_build_object('status','deleted','receipt_paths',to_jsonb(v_receipt_paths));
end;
$$;
revoke all on function public.admin_delete_order(uuid) from public,anon;
grant execute on function public.admin_delete_order(uuid) to authenticated;

create or replace function public.admin_delete_vendor(p_vendor_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
  v_vendor public.vendors%rowtype;
begin
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_vendor_id is null then raise exception 'Store id is required' using errcode='22023'; end if;

  select * into v_vendor from public.vendors where id=p_vendor_id for update;
  if not found then return 'missing'; end if;
  if exists(select 1 from public.orders o where o.vendor_id=v_vendor.id)
     or exists(select 1 from public.merchant_ledger_entries e where e.vendor_id=v_vendor.id)
     or exists(select 1 from public.merchant_settlements s where s.vendor_id=v_vendor.id)
     or exists(select 1 from public.support_tickets t where t.vendor_id=v_vendor.id)
     or exists(select 1 from public.commission_rules r where r.vendor_id=v_vendor.id)
     or exists(select 1 from public.merchant_applications a where a.vendor_id=v_vendor.id)
     or exists(select 1 from public.merchant_ledger_backfill_runs r where r.vendor_id=v_vendor.id)
     or exists(select 1 from public.merchant_ledger_backfill_candidates b where b.vendor_id=v_vendor.id)
     or exists(select 1 from public.coupon_usages cu join public.coupons c on c.id=cu.coupon_id where c.vendor_id=v_vendor.id)
     or exists(select 1 from public.cart_items ci join public.products p on p.id=ci.product_id where p.vendor_id=v_vendor.id) then
    return 'linked';
  end if;

  begin
    delete from public.vendors where id=v_vendor.id;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'admin_store_deleted','vendor',v_vendor.id,
      jsonb_build_object('business_name',v_vendor.business_name,'owner_id',v_vendor.owner_id));
  exception when foreign_key_violation then
    return 'linked';
  end;
  return 'deleted';
end;
$$;
revoke all on function public.admin_delete_vendor(uuid) from public,anon;
grant execute on function public.admin_delete_vendor(uuid) to authenticated;

create or replace function public.admin_delete_merchant_account(p_profile_id uuid)
returns text language plpgsql security definer set search_path='' as $$
declare
  v_profile public.profiles%rowtype;
begin
  if auth.uid() is null or public.current_app_role()<>'super_admin'::public.user_role then
    raise exception 'Super administrator access required' using errcode='42501';
  end if;
  if p_profile_id is null or p_profile_id=auth.uid() then
    raise exception 'A different merchant account is required' using errcode='22023';
  end if;

  select * into v_profile from public.profiles where id=p_profile_id for update;
  if not found then return 'missing'; end if;
  if v_profile.role<>'vendor'::public.user_role then return 'not_merchant'; end if;
  if exists(select 1 from public.vendors v where v.owner_id=v_profile.id)
     or exists(select 1 from public.orders o where o.customer_id=v_profile.id or o.driver_id=v_profile.id)
     or exists(select 1 from public.merchant_applications a where a.owner_id=v_profile.id)
     or exists(select 1 from public.merchant_ledger_entries e where e.created_by=v_profile.id)
     or exists(select 1 from public.merchant_settlements s where s.created_by=v_profile.id or s.confirmed_by=v_profile.id)
     or exists(select 1 from public.wallet_transactions w join public.wallets x on x.id=w.wallet_id where x.user_id=v_profile.id)
     or exists(select 1 from public.wallets w where w.user_id=v_profile.id and w.balance<>0)
     or exists(select 1 from public.audit_logs a where a.actor_id=v_profile.id)
     or exists(select 1 from public.order_status_history h where h.actor_id=v_profile.id)
     or exists(select 1 from public.support_tickets t where t.requester_id=v_profile.id or t.assigned_to=v_profile.id)
     or exists(select 1 from public.support_messages m where m.author_id=v_profile.id)
     or exists(select 1 from public.used_listings l where l.owner_id=v_profile.id)
     or exists(select 1 from public.used_listing_inquiries i where i.seller_id=v_profile.id or i.buyer_id=v_profile.id)
     or exists(select 1 from public.used_listing_messages m where m.sender_id=v_profile.id)
     or exists(select 1 from public.used_listing_reports r where r.reporter_id=v_profile.id)
     or exists(select 1 from public.used_listing_status_history h where h.actor_id=v_profile.id) then
    return 'linked';
  end if;

  begin
    delete from auth.users where id=v_profile.id;
    if not found then return 'missing'; end if;
    insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'admin_merchant_account_deleted','profile',v_profile.id,
      jsonb_build_object('email',v_profile.email));
  exception when foreign_key_violation then
    return 'linked';
  end;
  return 'deleted';
end;
$$;
revoke all on function public.admin_delete_merchant_account(uuid) from public,anon;
grant execute on function public.admin_delete_merchant_account(uuid) to authenticated;

select pg_notify('pgrst','reload schema');
