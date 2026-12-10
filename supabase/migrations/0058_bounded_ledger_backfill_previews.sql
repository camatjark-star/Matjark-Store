create or replace function public.preview_merchant_ledger_backfill(p_vendor_id uuid default null,p_fallback_rate numeric default null)
returns table(run_id uuid,eligible_count integer,skipped_count integer,gross_total numeric,commission_total numeric,net_total numeric)
language plpgsql security definer set search_path='' as $$
declare v_run uuid; v_skipped integer; v_eligible integer; v_gross numeric(14,2); v_commission numeric(14,2); v_net numeric(14,2);
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_vendor_id is not null and not exists(select 1 from public.vendors where id=p_vendor_id) then raise exception 'Merchant not found' using errcode='P0002'; end if;
  if p_fallback_rate is not null and (p_fallback_rate<0 or p_fallback_rate>100) then raise exception 'Fallback commission must be from 0 to 100 percent' using errcode='22023'; end if;
  insert into public.merchant_ledger_backfill_runs(vendor_id,fallback_rate,created_by) values(p_vendor_id,p_fallback_rate,auth.uid()) returning id into v_run;
  with delivered as (
    select o.id,o.vendor_id,o.order_number,o.delivered_at,o.updated_at,o.subtotal,o.discount_amount,v.category_id
    from public.orders o join public.vendors v on v.id=o.vendor_id
    where o.status='delivered' and o.delivered_at is not null and (p_vendor_id is null or o.vendor_id=p_vendor_id)
      and not exists(select 1 from public.merchant_ledger_entries l where l.order_id=o.id and l.entry_type='order_accrual')
  ), rules as (
    select d.*,r.rate_percent,r.fixed_fee from delivered d left join lateral (
      select cr.rate_percent,cr.fixed_fee from public.commission_rules cr
      where cr.is_active and (cr.vendor_id is null or cr.vendor_id=d.vendor_id) and (cr.category_id is null or cr.category_id=d.category_id)
        and cr.starts_at<=d.delivered_at and (cr.ends_at is null or cr.ends_at>d.delivered_at)
      order by (cr.vendor_id is not null)::int desc,(cr.category_id is not null)::int desc,cr.starts_at desc limit 1
    ) r on true
  ), picked as (
    select *,coalesce(rate_percent,p_fallback_rate) as applied_rate,coalesce(fixed_fee,0) as applied_fixed from rules
  ), inserted as (
    insert into public.merchant_ledger_backfill_candidates(run_id,order_id,vendor_id,effective_at,gross_amount,commission_amount,net_amount,commission_rate,fixed_fee)
    select v_run,id,vendor_id,delivered_at,greatest(0,subtotal-discount_amount),
      least(greatest(0,subtotal-discount_amount),round(greatest(0,subtotal-discount_amount)*applied_rate/100+applied_fixed,2)),
      greatest(0,subtotal-discount_amount)-least(greatest(0,subtotal-discount_amount),round(greatest(0,subtotal-discount_amount)*applied_rate/100+applied_fixed,2)),applied_rate,applied_fixed
    from picked where applied_rate is not null order by delivered_at,id limit 100 returning *
  ) select count(*)::int,coalesce(sum(gross_amount),0),coalesce(sum(commission_amount),0),coalesce(sum(net_amount),0)
    into v_eligible,v_gross,v_commission,v_net from inserted;
  select count(*)::int into v_skipped from public.orders o
    where o.status='delivered' and o.delivered_at is not null and (p_vendor_id is null or o.vendor_id=p_vendor_id)
      and not exists(select 1 from public.merchant_ledger_entries l where l.order_id=o.id and l.entry_type='order_accrual')
      and not exists(select 1 from public.merchant_ledger_backfill_candidates c where c.run_id=v_run and c.order_id=o.id);
  update public.merchant_ledger_backfill_runs set eligible_count=v_eligible,skipped_count=v_skipped,gross_total=v_gross,commission_total=v_commission,net_total=v_net where id=v_run;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'merchant_ledger_backfill_preview','merchant_ledger_backfill',v_run,jsonb_build_object('vendor_id',p_vendor_id,'fallback_rate',p_fallback_rate,'eligible',v_eligible,'skipped',v_skipped,'gross',v_gross,'commission',v_commission,'net',v_net));
  return query select v_run,v_eligible,v_skipped,v_gross,v_commission,v_net;
end;
$$;
