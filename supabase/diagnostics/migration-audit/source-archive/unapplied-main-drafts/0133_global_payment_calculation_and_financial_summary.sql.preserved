begin;

create or replace function public.calculate_global_payment_split(
  p_product_amount numeric,p_tax_amount numeric,p_shipping_amount numeric,p_deposit_percent numeric,p_payment_mode text
)
returns table(amount_due_now_egp numeric,amount_due_at_delivery_egp numeric)
language plpgsql immutable set search_path='' as $$
declare v_total numeric(14,2); v_deposit numeric(14,2);
begin
  if p_product_amount is null or p_product_amount<0 or p_tax_amount is null or p_tax_amount<0
    or p_shipping_amount is null or p_shipping_amount<0 or p_deposit_percent is null
    or p_deposit_percent<0 or p_deposit_percent>100 or p_payment_mode is null or p_payment_mode not in ('cod','prepaid') then
    raise exception 'Global payment split input is invalid' using errcode='22023';
  end if;
  v_total:=round(p_product_amount+p_tax_amount+p_shipping_amount,2);
  if p_payment_mode='cod' then
    v_deposit:=round(p_shipping_amount*p_deposit_percent/100,2);
    return query select v_deposit,round(v_total-v_deposit,2);
  else
    return query select v_total,0::numeric;
  end if;
end;
$$;
revoke all on function public.calculate_global_payment_split(numeric,numeric,numeric,numeric,text) from public,anon,authenticated;

do $$
declare v_definition text; v_updated text;
begin
  v_definition:=pg_get_functiondef('public.snapshot_global_order_payment_allocations(uuid,text,text)'::regprocedure);
  v_updated:=replace(v_definition,
    'v_method text; v_enabled boolean;',
    'v_method text; v_enabled boolean; v_split record;');
  if v_updated=v_definition then raise exception 'Global payment split declaration was not found'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'v_product:=round(v_order.subtotal,2);'||E'\n'||'    v_shipping:=round(v_order.delivery_fee,2);',
    'v_product:=round(v_order.subtotal,2);'||E'\n'||'    v_shipping:=round(v_order.delivery_fee,2);'||E'\n'||
    '    select * into v_split from public.calculate_global_payment_split(v_product,v_order.tax_amount,v_shipping,v_percent,p_payment_mode);');
  if v_updated=v_definition then raise exception 'Global payment split invocation could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'v_due_now:=round(v_shipping*v_percent/100,2);'||E'\n'||'      v_due_delivery:=round(v_order.total_amount-v_due_now,2);',
    'v_due_now:=v_split.amount_due_now_egp;'||E'\n'||'      v_due_delivery:=v_split.amount_due_at_delivery_egp;');
  if v_updated=v_definition then raise exception 'Global COD amount allocation could not be installed'; end if;
  v_definition:=v_updated;
  v_updated:=replace(v_definition,
    'v_due_now:=round(v_order.total_amount,2);'||E'\n'||'      v_due_delivery:=0;',
    'v_due_now:=v_split.amount_due_now_egp;'||E'\n'||'      v_due_delivery:=v_split.amount_due_at_delivery_egp;');
  if v_updated=v_definition then raise exception 'Global prepaid amount allocation could not be installed'; end if;
  execute v_updated;
end;
$$;

create or replace function public.get_global_financial_summary(p_from timestamptz default null,p_to timestamptz default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_sales numeric(14,2); v_collected numeric(14,2); v_receivable numeric(14,2);
  v_expected_cost numeric(14,2); v_actual_cost numeric(14,2); v_refunds numeric(14,2); v_settled numeric(14,2);
  v_customer_count bigint; v_order_count bigint; v_fulfillment_count bigint;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role
    or public.has_staff_permission('payments.manage')) then
    raise exception 'Payment management permission required' using errcode='42501';
  end if;
  select count(distinct o.id),count(distinct o.customer_id),coalesce(sum(o.total_amount),0)
    into v_order_count,v_customer_count,v_sales
  from public.orders o join public.global_fulfillments f on f.order_id=o.id
  where o.status not in ('cancelled','refunded') and (p_from is null or o.created_at>=p_from) and (p_to is null or o.created_at<p_to);
  select count(*) into v_fulfillment_count from public.global_fulfillments f
  where f.status not in ('cancelled','returned') and (p_from is null or f.created_at>=p_from) and (p_to is null or f.created_at<p_to);
  select coalesce(sum(p.amount) filter(where p.status='paid'),0)+coalesce((
      select sum(c.amount) from public.global_customer_collections c join public.orders o on o.id=c.order_id
      where (p_from is null or c.collected_at>=p_from) and (p_to is null or c.collected_at<p_to)
        and o.status not in ('cancelled','refunded')),0)
    into v_collected
  from public.payments p join public.orders o on o.id=p.order_id and o.fulfillment_type='global'
  where (p_from is null or p.created_at>=p_from) and (p_to is null or p.created_at<p_to);
  select coalesce(sum(greatest(coalesce(a.amount_due_now_egp+a.amount_due_at_delivery_egp,o.total_amount)
      -coalesce(p.paid,0)-coalesce(c.collected,0),0)),0)
    into v_receivable
  from public.orders o left join public.global_order_payment_allocations a on a.order_id=o.id
  left join lateral (select sum(payment.amount) as paid from public.payments payment where payment.order_id=o.id and payment.status='paid') p on true
  left join lateral (select sum(collection.amount) as collected from public.global_customer_collections collection where collection.order_id=o.id) c on true
  where o.fulfillment_type='global' and o.status not in ('cancelled','refunded')
    and (p_from is null or o.created_at>=p_from) and (p_to is null or o.created_at<p_to);
  select coalesce(sum(entry.base_amount) filter(where entry.entry_type in ('supplier_cost','international_shipping') and entry.entry_state='expected'),0)
      +coalesce(sum(entry.base_amount) filter(where entry.entry_type='reversal' and entry.entry_state='reversed'),0),
    coalesce(sum(entry.base_amount) filter(where entry.entry_type in ('supplier_cost','international_shipping','actual_fee') and entry.entry_state in ('actual','reconciled')),0),
    coalesce(sum(entry.base_amount) filter(where entry.entry_type='refund' and entry.entry_state in ('actual','reconciled')),0)
    into v_expected_cost,v_actual_cost,v_refunds
  from public.global_financial_entries entry
  where (p_from is null or entry.created_at>=p_from) and (p_to is null or entry.created_at<p_to);
  select coalesce(sum(settlement.base_amount_egp),0) into v_settled from public.global_financial_settlements settlement
  where (p_from is null or settlement.settled_at>=p_from) and (p_to is null or settlement.settled_at<p_to);
  return jsonb_build_object(
    'orders',v_order_count,'customers',v_customer_count,'fulfillments',v_fulfillment_count,'sales_egp',round(v_sales,2),
    'collected_egp',round(v_collected,2),'receivable_egp',round(v_receivable,2),
    'expected_supplier_and_shipping_cost_egp',round(v_expected_cost,2),'actual_recorded_cost_egp',round(v_actual_cost,2),
    'refunds_egp',round(v_refunds,2),'settled_egp',round(v_settled,2),
    'unsettled_recorded_cost_egp',round(greatest(v_actual_cost-v_settled,0),2),
    'expected_profit_egp',round(v_sales-v_expected_cost,2),
    'profit_after_recorded_cost_egp',round(v_sales+v_refunds-v_actual_cost,2),
    'collection_differences_tracked',true);
end;
$$;
revoke all on function public.get_global_financial_summary(timestamptz,timestamptz) from public,anon;
grant execute on function public.get_global_financial_summary(timestamptz,timestamptz) to authenticated;

notify pgrst,'reload schema';
commit;
