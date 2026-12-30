alter table public.merchant_ledger_entries add column if not exists effective_at timestamptz;
-- The new accounting date is metadata derived from the original ledger timestamp.
-- Rebuild the guard inside this transactional migration for the one-time fill.
drop trigger if exists merchant_ledger_immutable on public.merchant_ledger_entries;
update public.merchant_ledger_entries set effective_at=created_at where effective_at is null;
alter table public.merchant_ledger_entries alter column effective_at set default now();
alter table public.merchant_ledger_entries alter column effective_at set not null;
create trigger merchant_ledger_immutable before update or delete on public.merchant_ledger_entries for each row execute function public.prevent_finance_mutation();
create index if not exists merchant_ledger_vendor_effective_idx on public.merchant_ledger_entries(vendor_id,effective_at desc);

create table if not exists public.merchant_ledger_backfill_runs(
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid references public.vendors(id) on delete restrict,
  fallback_rate numeric(7,4) check(fallback_rate between 0 and 100),
  status text not null default 'preview' check(status in ('preview','posted')),
  eligible_count integer not null default 0,
  skipped_count integer not null default 0,
  posted_count integer not null default 0,
  gross_total numeric(14,2) not null default 0,
  commission_total numeric(14,2) not null default 0,
  net_total numeric(14,2) not null default 0,
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  committed_at timestamptz
);
create table if not exists public.merchant_ledger_backfill_candidates(
  run_id uuid not null references public.merchant_ledger_backfill_runs(id) on delete cascade,
  order_id uuid not null references public.orders(id) on delete restrict,
  vendor_id uuid not null references public.vendors(id) on delete restrict,
  effective_at timestamptz not null,
  gross_amount numeric(12,2) not null,
  commission_amount numeric(12,2) not null,
  net_amount numeric(12,2) not null,
  commission_rate numeric(7,4) not null,
  fixed_fee numeric(12,2) not null,
  currency text not null default 'EGP',
  primary key(run_id,order_id),
  check(gross_amount>=0 and commission_amount>=0 and net_amount>=0 and fixed_fee>=0)
);
alter table public.merchant_ledger_backfill_runs enable row level security;
alter table public.merchant_ledger_backfill_candidates enable row level security;
revoke all on public.merchant_ledger_backfill_runs,public.merchant_ledger_backfill_candidates from public,anon,authenticated;
grant select on public.merchant_ledger_backfill_runs,public.merchant_ledger_backfill_candidates to authenticated;
create policy ledger_backfill_staff_read on public.merchant_ledger_backfill_runs for select to authenticated using(public.has_staff_permission('settlements.manage'));
create policy ledger_backfill_candidate_staff_read on public.merchant_ledger_backfill_candidates for select to authenticated using(public.has_staff_permission('settlements.manage'));

create or replace function public.preview_merchant_ledger_backfill(p_vendor_id uuid default null,p_fallback_rate numeric default null)
returns table(run_id uuid,eligible_count integer,skipped_count integer,gross_total numeric,commission_total numeric,net_total numeric)
language plpgsql security definer set search_path='' as $$
declare v_run uuid; v_skipped integer; v_eligible integer; v_gross numeric(14,2); v_commission numeric(14,2); v_net numeric(14,2);
begin
  if not public.has_staff_permission('settlements.manage') then raise exception 'Settlement permission required' using errcode='42501'; end if;
  if p_vendor_id is not null and not exists(select 1 from public.vendors where id=p_vendor_id) then raise exception 'Merchant not found' using errcode='P0002'; end if;
  if p_fallback_rate is not null and (p_fallback_rate<0 or p_fallback_rate>100) then raise exception 'Fallback commission must be from 0 to 100 percent' using errcode='22023'; end if;
  insert into public.merchant_ledger_backfill_runs(vendor_id,fallback_rate,created_by)
    values(p_vendor_id,p_fallback_rate,auth.uid()) returning id into v_run;
  with delivered as (
    select o.id,o.vendor_id,o.order_number,o.delivered_at,o.updated_at,o.subtotal,o.discount_amount,v.category_id
    from public.orders o join public.vendors v on v.id=o.vendor_id
    where o.status='delivered' and o.delivered_at is not null and (p_vendor_id is null or o.vendor_id=p_vendor_id)
      and not exists(select 1 from public.merchant_ledger_entries l where l.order_id=o.id and l.entry_type='order_accrual')
  ), rules as (
    select d.*,r.rate_percent,r.fixed_fee
    from delivered d left join lateral (
      select cr.rate_percent,cr.fixed_fee from public.commission_rules cr
      where cr.is_active and (cr.vendor_id is null or cr.vendor_id=d.vendor_id)
        and (cr.category_id is null or cr.category_id=d.category_id)
        and cr.starts_at<=d.delivered_at and (cr.ends_at is null or cr.ends_at>d.delivered_at)
      order by (cr.vendor_id is not null)::int desc,(cr.category_id is not null)::int desc,cr.starts_at desc limit 1
    ) r on true
  ), picked as (
    select *,coalesce(rate_percent,p_fallback_rate) as applied_rate,coalesce(fixed_fee,0) as applied_fixed
    from rules
  ), inserted as (
    insert into public.merchant_ledger_backfill_candidates(run_id,order_id,vendor_id,effective_at,gross_amount,commission_amount,net_amount,commission_rate,fixed_fee)
    select v_run,id,vendor_id,delivered_at,greatest(0,subtotal-discount_amount),
      least(greatest(0,subtotal-discount_amount),round(greatest(0,subtotal-discount_amount)*applied_rate/100+applied_fixed,2)),
      greatest(0,subtotal-discount_amount)-least(greatest(0,subtotal-discount_amount),round(greatest(0,subtotal-discount_amount)*applied_rate/100+applied_fixed,2)),applied_rate,applied_fixed
    from picked where applied_rate is not null returning *
  ) select count(*)::int,coalesce(sum(gross_amount),0),coalesce(sum(commission_amount),0),coalesce(sum(net_amount),0)
    into v_eligible,v_gross,v_commission,v_net from inserted;
  select count(*)::int into v_skipped from public.orders o
    where o.status='delivered' and o.delivered_at is not null and (p_vendor_id is null or o.vendor_id=p_vendor_id)
      and not exists(select 1 from public.merchant_ledger_entries l where l.order_id=o.id and l.entry_type='order_accrual')
      and not exists(select 1 from public.merchant_ledger_backfill_candidates c where c.run_id=v_run and c.order_id=o.id);
  update public.merchant_ledger_backfill_runs r set eligible_count=v_eligible,skipped_count=v_skipped,gross_total=v_gross,commission_total=v_commission,net_total=v_net where r.id=v_run;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),'merchant_ledger_backfill_preview','merchant_ledger_backfill',v_run,jsonb_build_object('vendor_id',p_vendor_id,'fallback_rate',p_fallback_rate,'eligible',v_eligible,'skipped',v_skipped,'gross',v_gross,'commission',v_commission,'net',v_net));
  return query select v_run,v_eligible,v_skipped,v_gross,v_commission,v_net;
end;
$$;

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
revoke all on function public.preview_merchant_ledger_backfill(uuid,numeric) from public,anon;
revoke all on function public.commit_merchant_ledger_backfill(uuid) from public,anon;
grant execute on function public.preview_merchant_ledger_backfill(uuid,numeric) to authenticated;
grant execute on function public.commit_merchant_ledger_backfill(uuid) to authenticated;
