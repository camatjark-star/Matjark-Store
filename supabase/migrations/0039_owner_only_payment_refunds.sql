-- Refunds represent an external movement of money and are owner-only.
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
  if v_order.status <> 'delivered' then raise exception 'Only delivered orders can be refunded'; end if;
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
