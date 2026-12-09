-- Enforce order status transitions and keep payment verification owner-only.
create or replace function public.enforce_order_workflow()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor_is_admin boolean := public.is_admin();
  owns_order boolean := public.owns_vendor(old.vendor_id);
begin
  if new.payment_status is distinct from old.payment_status and not actor_is_admin then
    raise exception 'Payment status is managed by administrators' using errcode='42501';
  end if;
  if new.status is distinct from old.status then
    if not actor_is_admin and not owns_order then
      raise exception 'You cannot update this order' using errcode='42501';
    end if;
    if not (
      (old.status='pending' and new.status in ('accepted','cancelled')) or
      (old.status='accepted' and new.status in ('preparing','cancelled')) or
      (old.status='preparing' and new.status in ('ready','cancelled')) or
      (old.status='ready' and new.status in ('out_for_delivery','cancelled')) or
      (old.status='out_for_delivery' and new.status='delivered') or
      (old.status='delivered' and new.status='refunded' and actor_is_admin)
    ) then
      raise exception 'Invalid order status transition: % -> %', old.status, new.status using errcode='23514';
    end if;
    if new.status='accepted' and new.accepted_at is null then new.accepted_at := now(); end if;
    if new.status='delivered' and new.delivered_at is null then new.delivered_at := now(); end if;
  end if;
  return new;
end;
$$;
revoke all on function public.enforce_order_workflow() from public, anon, authenticated;
drop trigger if exists orders_workflow_guard on public.orders;
create trigger orders_workflow_guard before update on public.orders
  for each row execute function public.enforce_order_workflow();

create or replace function public.transition_order_status(p_order_id uuid, p_status public.order_status)
returns void language plpgsql security invoker set search_path=public,pg_temp as $$
begin
  update public.orders set status=p_status where id=p_order_id;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
end;
$$;
revoke all on function public.transition_order_status(uuid,public.order_status) from public, anon;
grant execute on function public.transition_order_status(uuid,public.order_status) to authenticated;
