create or replace function public.enforce_order_workflow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  actor_is_admin boolean := public.is_admin();
  can_manage_orders boolean := public.has_staff_permission('orders.manage');
  can_review_payments boolean := public.has_staff_permission('payments.manage');
  payment_review_rpc boolean := coalesce(current_setting('matjark.payment_review_rpc', true), '') = 'on';
  trusted_payment_webhook boolean := payment_review_rpc and auth.role() = 'service_role';
  owns_order boolean := public.owns_vendor(old.vendor_id);
begin
  if new.payment_status is distinct from old.payment_status
    and not actor_is_admin
    and not (can_review_payments and payment_review_rpc)
    and not trusted_payment_webhook then
    raise exception 'Payment status can only be changed by an authorized payment review' using errcode = '42501';
  end if;

  if can_manage_orders and not actor_is_admin
    and (to_jsonb(new) - array['status','accepted_at','delivered_at','updated_at','payment_status'])
      is distinct from (to_jsonb(old) - array['status','accepted_at','delivered_at','updated_at','payment_status']) then
    raise exception 'Scoped order managers may only change order status' using errcode = '42501';
  end if;

  if new.status is distinct from old.status then
    if not can_manage_orders and not owns_order then
      raise exception 'Order management permission required' using errcode = '42501';
    end if;

    if new.status = 'refunded' then
      if not actor_is_admin
        or old.status not in ('delivered','cancelled')
        or not exists (
          select 1 from public.payments p
          where p.order_id = new.id
            and p.status = 'refunded'
            and nullif(btrim(p.raw_response ->> 'refund_reference'), '') is not null
        ) then
        raise exception 'Refunded status requires a recorded payment refund' using errcode = '42501';
      end if;
    elsif old.status in ('delivered','cancelled','refunded') then
      raise exception 'Delivered, cancelled, and refunded orders cannot be reopened' using errcode = '23514';
    end if;

    if new.status in ('accepted','preparing','ready','out_for_delivery','delivered')
      and new.accepted_at is null then
      new.accepted_at := now();
    end if;
    if new.status = 'delivered' and new.delivered_at is null then
      new.delivered_at := now();
    end if;
  end if;

  return new;
end;
$$;
