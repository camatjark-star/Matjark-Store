alter table public.payment_webhook_events add column if not exists locked_at timestamptz;
create or replace function public.claim_payment_webhook_retries(p_limit integer default 25)
returns setof public.payment_webhook_events language plpgsql security definer set search_path='' as $$
begin
  if auth.role()<>'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  return query with due as (
    select id from public.payment_webhook_events
    where ((status='failed' and next_retry_at<=now()) or (status='processing' and locked_at<now()-interval '5 minutes')) and attempts<8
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
  trusted_payment_webhook boolean := payment_review_rpc and auth.role()='service_role';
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
