-- A paid order cancelled before fulfillment still needs a supported refund path.
-- The order status becomes refunded after the external transfer is recorded.
create or replace function public.review_payment_refund(
  p_payment_id uuid,
  p_reason text,
  p_refund_reference text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_payment public.payments%rowtype;
  v_order public.orders%rowtype;
  v_reason text := left(btrim(coalesce(p_reason, '')), 500);
  v_reference text := left(btrim(coalesce(p_refund_reference, '')), 160);
begin
  if public.current_app_role() <> 'super_admin' then
    raise exception 'Application owner access required' using errcode = '42501';
  end if;
  if p_payment_id is null or v_reason = '' or v_reference = '' then
    raise exception 'Payment, refund reason and external refund reference are required';
  end if;

  select * into v_payment
  from public.payments
  where id = p_payment_id
  for update;
  if not found then raise exception 'Payment not found' using errcode = 'P0002'; end if;
  if v_payment.status <> 'paid' then raise exception 'Only paid transactions can be refunded'; end if;

  select * into v_order
  from public.orders
  where id = v_payment.order_id
  for update;
  if not found then raise exception 'Order not found' using errcode = 'P0002'; end if;
  if v_order.status not in ('delivered', 'cancelled') then
    raise exception 'Only delivered or cancelled orders can be refunded';
  end if;
  if v_order.payment_status <> 'paid' then raise exception 'Order payment is not marked as paid'; end if;

  update public.payments
  set status = 'refunded',
      raw_response = coalesce(raw_response, '{}'::jsonb) || jsonb_build_object(
        'refund_reason', v_reason,
        'refund_reference', v_reference,
        'refund_recorded_by', auth.uid(),
        'refund_recorded_at', now()
      )
  where id = v_payment.id;

  update public.orders
  set status = 'refunded', payment_status = 'refunded'
  where id = v_order.id;

  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values(auth.uid(), 'payment_refund_recorded', 'payment', v_payment.id,
    jsonb_build_object('order_id', v_order.id, 'reason', v_reason, 'refund_reference', v_reference, 'amount', v_payment.amount));
end;
$$;

revoke all on function public.review_payment_refund(uuid, text, text) from public, anon;
grant execute on function public.review_payment_refund(uuid, text, text) to authenticated;

-- The order status notification covers a refund. Avoid a second customer alert
-- from the payment trigger for the same refund transaction.
drop trigger if exists trg_payment_status_notify on public.payments;
create trigger trg_payment_status_notify
after update of status on public.payments
for each row
when (old.status is distinct from new.status and new.status <> 'refunded')
execute function public.notify_payment_change();

create or replace function public.enforce_order_workflow()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  actor_is_admin boolean := public.is_admin();
  can_manage_orders boolean := public.has_staff_permission('orders.manage');
  can_review_payments boolean := public.has_staff_permission('payments.manage');
  payment_review_rpc boolean := coalesce(current_setting('matjark.payment_review_rpc',true),'')='on';
  owns_order boolean := public.owns_vendor(old.vendor_id);
begin
  if new.payment_status is distinct from old.payment_status and not actor_is_admin
    and not (can_review_payments and payment_review_rpc) then
    raise exception 'Payment status can only be changed by an authorized payment review' using errcode='42501';
  end if;
  if can_manage_orders and not actor_is_admin
     and (to_jsonb(new)-array['status','accepted_at','delivered_at','updated_at','payment_status'])
       is distinct from (to_jsonb(old)-array['status','accepted_at','delivered_at','updated_at','payment_status']) then
    raise exception 'Scoped order managers may only change order status' using errcode='42501';
  end if;
  if new.status is distinct from old.status then
    if not can_manage_orders and not owns_order then raise exception 'Order management permission required' using errcode='42501'; end if;
    if not (
      (old.status='pending' and new.status in ('accepted','cancelled')) or
      (old.status='accepted' and new.status in ('preparing','cancelled')) or
      (old.status='preparing' and new.status in ('ready','cancelled')) or
      (old.status='ready' and new.status in ('out_for_delivery','cancelled')) or
      (old.status='out_for_delivery' and new.status='delivered') or
      (old.status in ('delivered','cancelled') and new.status='refunded' and actor_is_admin)
    ) then raise exception 'Invalid order status transition: % -> %',old.status,new.status using errcode='23514'; end if;
    if new.status='accepted' and new.accepted_at is null then new.accepted_at:=now(); end if;
    if new.status='delivered' and new.delivered_at is null then new.delivered_at:=now(); end if;
  end if;
  return new;
end;
$$;
