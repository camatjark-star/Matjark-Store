begin;

-- An OAuth token is not proof that the supplier product API works. Reclassify
-- only legacy AliExpress rows whose public status message came from OAuth.
update public.global_dropship_providers as provider
set integration_status='credentials_saved',
    public_status_message='OAuth token saved; Product API not tested.',
    last_verified_at=null,
    last_error_code=null,
    updated_at=now()
where provider.id='aliexpress'
  and integration_status='connected'
  and public_status_message ilike '%OAuth%'
  and not exists (
    select 1 from public.global_supplier_integration_audit audit
    where audit.provider_id='aliexpress'
      and audit.event_type='api_test'
      and audit.outcome='success'
      and audit.created_at>=provider.updated_at
  );

create or replace function public.get_global_operations_dashboard_summary()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_can_finance boolean;
  v_products jsonb;
  v_fulfillments jsonb;
  v_finance jsonb;
  v_alerts jsonb;
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role
      or public.has_staff_permission('catalog.manage')
      or public.has_staff_permission('orders.manage')) then
    raise exception 'Dropshipping dashboard permission required' using errcode='42501';
  end if;
  v_can_finance:=public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('payments.manage');

  select jsonb_build_object(
    'total',count(*),
    'published',count(*) filter (where source_status='published'),
    'review',count(*) filter (where source_status='review'),
    'draft',count(*) filter (where source_status='draft'),
    'unavailable',count(*) filter (where source_status='published' and synced_stock<=0),
    'needs_sync',count(*) filter (where source_status='published' and (last_synced_at is null or last_synced_at<now()-interval '24 hours'))
  ) into v_products
  from public.global_product_sources;

  select jsonb_build_object(
    'total',count(*),
    'by_status',coalesce((select jsonb_object_agg(status,status_count) from (
      select status,count(*) as status_count from public.global_fulfillments group by status
    ) counts),'{}'::jsonb),
    'new_orders',count(*) filter (where created_at>=now()-interval '24 hours'),
    'delayed',count(*) filter (where expected_delivery_to<current_date and status not in ('delivered','cancelled','returned')),
    'awaiting_purchase',count(*) filter (where status='awaiting_purchase')
  ) into v_fulfillments
  from public.global_fulfillments;

  if v_can_finance then
    with global_orders as (
      select distinct o.id,o.total_amount,o.status
      from public.orders o join public.global_fulfillments f on f.order_id=o.id
      where o.status not in ('cancelled','refunded')
    ), paid as (
      select p.order_id,coalesce(sum(p.amount) filter (where p.status='paid'),0) as paid_amount
      from public.payments p join global_orders o on o.id=p.order_id group by p.order_id
    ), sales as (
      select coalesce(sum(o.total_amount),0) as value from global_orders o
    ), collections as (
      select coalesce(sum(p.paid_amount),0) as value from paid p
    ), due as (
      select coalesce(sum(greatest(o.total_amount-coalesce(p.paid_amount,0),0)),0) as value
      from global_orders o left join paid p on p.order_id=o.id
    ), expected_cost as (
      select coalesce(sum((f.product_cost_snapshot+f.shipping_cost_snapshot)*f.fx_rate_snapshot),0) as value
      from public.global_fulfillments f where f.status not in ('cancelled','returned')
    ), actual_cost as (
      select
      coalesce(sum(e.base_amount) filter (where e.entry_type in ('supplier_cost','international_shipping','actual_fee','reversal') and e.entry_state in ('actual','reconciled')),0) as total,
        coalesce(sum(e.base_amount) filter (where e.entry_type='international_shipping' and e.entry_state in ('actual','reconciled')),0) as shipping,
        coalesce(sum(e.base_amount) filter (where e.entry_type='actual_fee' and e.entry_state in ('actual','reconciled')),0) as fees,
        coalesce(sum(e.base_amount) filter (where e.entry_type='refund' and e.entry_state in ('actual','reconciled')),0) as refunds
      from public.global_financial_entries e
    )
    select jsonb_build_object(
      'available',true,
      'sales_egp',sales.value,
      'collected_egp',collections.value,
      'receivable_egp',due.value,
      'expected_supplier_cost_egp',expected_cost.value,
      'actual_recorded_cost_egp',actual_cost.total,
      'actual_shipping_egp',actual_cost.shipping,
      'actual_fees_egp',actual_cost.fees,
      'refunds_egp',actual_cost.refunds,
      'expected_profit_egp',sales.value-expected_cost.value,
      'profit_after_recorded_cost_egp',sales.value-actual_cost.total+actual_cost.refunds
    ) into v_finance
    from sales,collections,due,expected_cost,actual_cost;
  else
    v_finance:=jsonb_build_object('available',false);
  end if;

  select jsonb_build_object(
    'provider_errors',(select count(*) from public.global_dropship_providers where integration_status='error'),
    'tokens_expiring_24h',(select count(*) from public.global_supplier_accounts where deleted_at is null and status='connected' and expires_at is not null and expires_at<=now()+interval '24 hours'),
    'low_stock',coalesce((v_products->>'unavailable')::bigint,0),
    'stale_products',coalesce((v_products->>'needs_sync')::bigint,0),
    'late_shipments',coalesce((v_fulfillments->>'delayed')::bigint,0),
    'purchase_approvals',coalesce((v_fulfillments->>'awaiting_purchase')::bigint,0),
    'failed_payments',(select count(distinct p.id) from public.payments p join public.global_fulfillments f on f.order_id=p.order_id where p.status='failed'),
    'failed_import_jobs',(select count(*) from public.global_import_jobs where status in ('partial','failed','blocked')),
    'failed_or_blocked_jobs',(select count(*) from public.global_background_jobs where status in ('retry','blocked','dead')),
    'collection_differences_tracked',false,
    'supplier_wallet_balances_tracked',false,
    'supplier_price_change_alerts_tracked',false
  ) into v_alerts;

  return jsonb_build_object(
    'aliexpress_token_active',exists(
      select 1 from public.global_supplier_accounts account
      where account.provider_id='aliexpress' and account.deleted_at is null
        and account.status='connected'
        and (account.expires_at is null or account.expires_at>now())
    ),
    'products',v_products,'fulfillments',v_fulfillments,'finance',v_finance,'alerts',v_alerts
  );
end;
$$;
revoke all on function public.get_global_operations_dashboard_summary() from public,anon;
grant execute on function public.get_global_operations_dashboard_summary() to authenticated;

commit;
