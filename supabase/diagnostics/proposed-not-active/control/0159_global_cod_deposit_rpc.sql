begin;

create or replace function public.create_parent_order_with_global_cod_deposit(
  p_address_id uuid,
  p_notes text,
  p_idempotency_key text,
  p_deposit_payment_method text
)
returns table(parent_order_id uuid,order_number text,total_amount numeric)
language plpgsql
security definer
set search_path=''
as $$
declare
  v_result record;
  v_configured_method text;
  v_configured_rate numeric;
  v_deposit_enabled boolean:=false;
begin
  if p_deposit_payment_method not in ('vodafone_cash','instapay') then
    raise exception 'Global COD deposit method is invalid' using errcode='22023';
  end if;
  select coalesce(s.value #>> '{}','') into v_configured_method
  from public.app_settings s
  where s.key='global_shipping.cod_deposit.payment_method';
  select coalesce((s.value #>> '{}')::numeric,50) into v_configured_rate
  from public.app_settings s
  where s.key='global_shipping.cod_deposit.rate_percent';
  select coalesce((s.value #>> '{}')::boolean,false) into v_deposit_enabled
  from public.app_settings s
  where s.key='payments.'||p_deposit_payment_method||'.enabled';

  if not v_deposit_enabled then
    raise exception 'The selected COD deposit transfer method is disabled' using errcode='23514';
  end if;
  if coalesce(v_configured_rate,0)>0
    and v_configured_method<>p_deposit_payment_method then
    raise exception 'The selected COD deposit method differs from the approved platform policy' using errcode='23514';
  end if;

  select r.* into v_result
  from public.create_parent_order_with_options(
    p_address_id,
    p_notes,
    'cash',
    p_idempotency_key
  ) r;
  if v_result.parent_order_id is null then
    raise exception 'Global COD checkout did not create a parent order' using errcode='23514';
  end if;
  if not exists(
    select 1
    from public.orders customer_order
    where customer_order.parent_order_id=v_result.parent_order_id
      and customer_order.fulfillment_type='global'
  ) then
    raise exception 'Global COD checkout requires at least one global order' using errcode='23514';
  end if;

  if to_regprocedure('public.refresh_global_fulfillment_payment_snapshot(uuid)') is not null then
    perform public.refresh_global_fulfillment_payment_snapshot(v_result.parent_order_id);
  end if;

  return query
  select v_result.parent_order_id,v_result.order_number,v_result.total_amount;
end;
$$;

revoke all on function public.create_parent_order_with_global_cod_deposit(uuid,text,text,text) from public,anon;
grant execute on function public.create_parent_order_with_global_cod_deposit(uuid,text,text,text) to authenticated;

notify pgrst,'reload schema';
commit;
