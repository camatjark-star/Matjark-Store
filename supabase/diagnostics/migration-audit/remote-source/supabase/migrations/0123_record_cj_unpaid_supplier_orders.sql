begin;
alter table public.global_fulfillments
  add column if not exists provider_order_reference text;
create unique index if not exists global_fulfillments_provider_order_reference_uidx
  on public.global_fulfillments(provider_id,provider_order_reference)
  where provider_order_reference is not null;
create or replace function public.record_global_cj_order_submission(
  p_fulfillment_id uuid,
  p_provider_order_reference text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_f public.global_fulfillments%rowtype;
  v_reference text:=nullif(btrim(coalesce(p_provider_order_reference,'')),'');
begin
  if v_actor is null or not public.is_active_account()
    or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then
    raise exception 'Order management permission required' using errcode='42501';
  end if;
  if p_fulfillment_id is null or v_reference is null or length(v_reference)>180
    or v_reference ~ '[[:space:][:cntrl:]]' then
    raise exception 'CJ supplier order reference is invalid' using errcode='22023';
  end if;

  select * into v_f from public.global_fulfillments where id=p_fulfillment_id for update;
  if not found then raise exception 'Supplier fulfillment not found' using errcode='P0002'; end if;
  if v_f.provider_id<>'cj' or v_f.status<>'purchase_approved' then
    raise exception 'CJ supplier fulfillment must be approved before submission' using errcode='23514';
  end if;
  if v_f.provider_order_reference is not null then
    if v_f.provider_order_reference=v_reference then return true; end if;
    raise exception 'A different CJ supplier order is already recorded' using errcode='23514';
  end if;

  update public.global_fulfillments
    set provider_order_reference=v_reference,updated_at=now()
    where id=v_f.id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_cj_unpaid_order_created','global_fulfillment',v_f.id,
      jsonb_build_object('order_id',v_f.order_id,'provider_order_reference_present',true,'payment_status','unpaid'));
  return true;
end;
$$;
revoke all on function public.record_global_cj_order_submission(uuid,text) from public,anon;
grant execute on function public.record_global_cj_order_submission(uuid,text) to authenticated;
notify pgrst,'reload schema';
commit;
