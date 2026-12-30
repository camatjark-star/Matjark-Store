begin;

create or replace function public.commit_merchant_ledger_backfill(p_run_id uuid)
returns table(posted_count integer,gross_total numeric,commission_total numeric,net_total numeric)
language plpgsql security definer set search_path='' as $$
declare r public.merchant_ledger_backfill_runs%rowtype; v_posted integer; v_gross numeric(14,2); v_commission numeric(14,2); v_net numeric(14,2);
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  select * into r from public.merchant_ledger_backfill_runs where id=p_run_id for update;
  if not found or r.status<>'preview' or r.created_by<>auth.uid() then raise exception 'A preview created by this staff account is required' using errcode='42501'; end if;
  with posted as (
    insert into public.merchant_ledger_entries(vendor_id,order_id,entry_type,gross_amount,commission_amount,net_amount,currency,commission_rate,reference,notes,effective_at,created_by)
    select c.vendor_id,c.order_id,'order_accrual',c.gross_amount,c.commission_amount,c.net_amount,c.currency,c.commission_rate,o.order_number,
      'Historical backfill preview '||r.id::text||'; commission evaluated against dated rules or explicit fallback rate.',c.effective_at,auth.uid()
    from public.merchant_ledger_backfill_candidates c join public.orders o on o.id=c.order_id
    where c.run_id=r.id and o.status='delivered' and o.delivered_at=c.effective_at
    on conflict(order_id) where entry_type='order_accrual' do nothing returning id,gross_amount,commission_amount,net_amount
  ) select count(*)::int,coalesce(sum(gross_amount),0),coalesce(sum(commission_amount),0),coalesce(sum(net_amount),0)
    into v_posted,v_gross,v_commission,v_net from posted;
  update public.merchant_ledger_backfill_runs set status='posted',posted_count=v_posted,committed_at=now() where id=r.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'merchant_ledger_backfill_committed','merchant_ledger_backfill',r.id,jsonb_build_object('posted_count',v_posted,'gross',v_gross,'commission',v_commission,'net',v_net,'preview_count',r.eligible_count));
  return query select v_posted,v_gross,v_commission,v_net;
end;
$$;
revoke all on function public.commit_merchant_ledger_backfill(uuid) from public,anon;
grant execute on function public.commit_merchant_ledger_backfill(uuid) to authenticated;

commit;
