create table if not exists public.payment_webhook_events(
  id bigint generated always as identity primary key,
  provider text not null check(provider ~ '^[a-z0-9_-]{2,40}$'),
  event_id text not null check(length(event_id) between 1 and 200),
  body_sha256 text not null check(body_sha256 ~ '^[0-9a-f]{64}$'),
  event_type text not null,
  order_id uuid,
  payment_reference text,
  amount numeric(12,2),
  currency text,
  payment_status text,
  event_payload jsonb not null default '{}'::jsonb,
  status text not null default 'received' check(status in ('received','processing','processed','rejected','failed')),
  attempts integer not null default 0 check(attempts>=0),
  next_retry_at timestamptz not null default now(),
  locked_at timestamptz,
  last_error text,
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  unique(provider,event_id)
);
create index if not exists payment_webhook_retry_idx on public.payment_webhook_events(next_retry_at,id) where status='failed';
alter table public.payment_webhook_events enable row level security;
revoke all on public.payment_webhook_events from public,anon,authenticated;
grant select,insert,update on public.payment_webhook_events to service_role;
grant usage,select on sequence public.payment_webhook_events_id_seq to service_role;

create or replace function public.apply_payment_webhook(
  p_provider text,p_event_id text,p_body_sha256 text,p_event_type text,p_order_id uuid,p_payment_reference text,
  p_amount numeric,p_currency text,p_success boolean,p_allowed_methods text[],p_event_payload jsonb default '{}'::jsonb
) returns text language plpgsql security definer set search_path='' as $$
declare e public.payment_webhook_events%rowtype; p public.payments%rowtype; o public.orders%rowtype;
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  insert into public.payment_webhook_events(provider,event_id,body_sha256,event_type,order_id,payment_reference,amount,currency,payment_status,event_payload)
    values(p_provider,p_event_id,p_body_sha256,p_event_type,p_order_id,left(p_payment_reference,200),p_amount,upper(p_currency),case when p_success then 'paid' else 'failed' end,coalesce(p_event_payload,'{}'::jsonb))
    on conflict(provider,event_id) do nothing;
  select * into e from public.payment_webhook_events where provider=p_provider and event_id=p_event_id for update;
  if e.body_sha256<>p_body_sha256 then raise exception 'Webhook event id reused with a different signed body' using errcode='23505'; end if;
  if e.status='processed' or e.status='rejected' then return 'duplicate'; end if;
  update public.payment_webhook_events set status='processing',attempts=case when e.status='processing' then attempts else attempts+1 end,locked_at=now(),last_error=null where id=e.id;
  select * into p from public.payments where order_id=p_order_id for update;
  if not found then
    update public.payment_webhook_events set status='rejected',last_error='payment_not_found',processed_at=now(),locked_at=null where id=e.id;
    return 'rejected';
  end if;
  select * into o from public.orders where id=p.order_id for update;
  if p.method::text<>all(coalesce(p_allowed_methods,array[]::text[])) or p.amount<>p_amount or upper(p.currency)<>upper(p_currency) or p.order_id<>p_order_id then
    update public.payment_webhook_events set status='rejected',last_error='payment_identity_or_amount_mismatch',processed_at=now(),locked_at=null where id=e.id;
    return 'rejected';
  end if;
  if o.status in ('cancelled','refunded') or p.status='refunded' then
    update public.payment_webhook_events set status='rejected',last_error='order_or_payment_not_payable',processed_at=now(),locked_at=null where id=e.id;
    return 'rejected';
  end if;
  if p.status='paid' then
    if p.provider_reference is not null and p.provider_reference is distinct from p_payment_reference then
      update public.payment_webhook_events set status='rejected',last_error='payment_already_has_a_different_capture',processed_at=now(),locked_at=null where id=e.id;
      return 'rejected';
    end if;
    update public.payment_webhook_events set status='processed',processed_at=now(),locked_at=null where id=e.id;
    return 'duplicate';
  end if;
  if p.status not in ('pending','failed') then
    update public.payment_webhook_events set status='rejected',last_error='payment_not_reviewable',processed_at=now(),locked_at=null where id=e.id;
    return 'rejected';
  end if;
  if p_success then
    update public.payments set status='paid',provider_reference=left(p_payment_reference,200),raw_response=coalesce(raw_response,'{}'::jsonb)||jsonb_build_object('webhook_provider',p_provider,'webhook_event_id',p_event_id) where id=p.id;
    perform set_config('matjark.payment_review_rpc','on',true);
    update public.orders set payment_status='paid' where id=o.id;
  else
    update public.payments set status='failed',raw_response=coalesce(raw_response,'{}'::jsonb)||jsonb_build_object('webhook_provider',p_provider,'webhook_event_id',p_event_id) where id=p.id;
    perform set_config('matjark.payment_review_rpc','on',true);
    update public.orders set payment_status='failed' where id=o.id;
  end if;
  update public.payment_webhook_events set status='processed',processed_at=now(),locked_at=null,last_error=null where id=e.id;
  insert into public.audit_logs(action,entity_type,entity_id,metadata)
    values('payment_webhook_processed','payment',p.id,jsonb_build_object('provider',p_provider,'event_id',p_event_id,'event_type',p_event_type,'order_id',o.id,'status',case when p_success then 'paid' else 'failed' end,'amount',p_amount,'currency',upper(p_currency)));
  return 'processed';
end;
$$;
revoke all on function public.apply_payment_webhook(text,text,text,text,uuid,text,numeric,text,boolean,text[],jsonb) from public,anon,authenticated;
grant execute on function public.apply_payment_webhook(text,text,text,text,uuid,text,numeric,text,boolean,text[],jsonb) to service_role;
create or replace function public.claim_payment_webhook_retries(p_limit integer default 25)
returns setof public.payment_webhook_events language plpgsql security definer set search_path='' as $$
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  return query with due as (
    select id from public.payment_webhook_events where ((status='failed' and next_retry_at<=now()) or (status='processing' and locked_at<now()-interval '5 minutes')) and attempts<8
    order by next_retry_at,id for update skip locked limit greatest(1,least(coalesce(p_limit,25),100))
  ) update public.payment_webhook_events e set status='processing',attempts=e.attempts+1,locked_at=now()
    from due where e.id=due.id returning e.*;
end;
$$;
revoke all on function public.claim_payment_webhook_retries(integer) from public,anon,authenticated;
grant execute on function public.claim_payment_webhook_retries(integer) to service_role;

create or replace function public.enforce_order_workflow()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor_is_admin boolean := public.is_admin();
  can_manage_orders boolean := public.has_staff_permission('orders.manage');
  can_review_payments boolean := public.has_staff_permission('payments.manage');
  payment_review_rpc boolean := coalesce(current_setting('matjark.payment_review_rpc',true),'')='on';
  trusted_payment_webhook boolean := coalesce(current_setting('matjark.payment_webhook_rpc',true),'')='on' and auth.role()='service_role';
  owns_order boolean := public.owns_vendor(old.vendor_id);
begin
  if new.payment_status is distinct from old.payment_status and not actor_is_admin
    and not (can_review_payments and payment_review_rpc) and not trusted_payment_webhook then
    raise exception 'Payment status can only be changed by an authorized payment review' using errcode='42501';
  end if;
  if can_manage_orders and not actor_is_admin
     and (to_jsonb(new)-array['status','accepted_at','delivered_at','updated_at','payment_status']) is distinct from (to_jsonb(old)-array['status','accepted_at','delivered_at','updated_at','payment_status']) then
    raise exception 'Scoped order managers may only change order status' using errcode='42501';
  end if;
  if new.status is distinct from old.status then
    if not can_manage_orders and not owns_order then raise exception 'Order management permission required' using errcode='42501'; end if;
    if not ((old.status='pending' and new.status in ('accepted','cancelled')) or (old.status='accepted' and new.status in ('preparing','cancelled'))
      or (old.status='preparing' and new.status in ('ready','cancelled')) or (old.status='ready' and new.status in ('out_for_delivery','cancelled'))
      or (old.status='out_for_delivery' and new.status='delivered') or (old.status in ('delivered','cancelled') and new.status='refunded' and actor_is_admin))
    then raise exception 'Invalid order status transition: % -> %',old.status,new.status using errcode='23514'; end if;
    if new.status='accepted' and new.accepted_at is null then new.accepted_at:=now(); end if;
    if new.status='delivered' and new.delivered_at is null then new.delivered_at:=now(); end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_order_workflow() from public,anon,authenticated;
