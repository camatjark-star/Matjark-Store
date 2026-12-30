begin;

alter table public.global_fulfillments
  add column if not exists customs_status text not null default 'not_arrived'
    check (customs_status in ('not_arrived','arrived','in_clearance','cleared','held','failed')),
  add column if not exists arrived_at_egypt timestamptz,
  add column if not exists customs_reference text,
  add column if not exists customs_note text not null default '',
  add column if not exists customs_updated_at timestamptz;

create or replace function public.record_global_customs_status(
  p_fulfillment_id uuid,p_status text,p_reference text,p_note text,p_occurred_at timestamptz default now()
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid(); v_f public.global_fulfillments%rowtype; v_ref text:=nullif(left(btrim(coalesce(p_reference,'')),180),'');
  v_note text:=left(btrim(coalesce(p_note,'')),1000); v_key text;
begin
  if v_actor is null or not public.is_active_account() or not (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')) then
    raise exception 'Order management permission required' using errcode='42501';
  end if;
  if p_fulfillment_id is null or p_status not in ('arrived','in_clearance','cleared','held','failed') or p_occurred_at is null
    or p_occurred_at>now()+interval '5 minutes' or (p_status in ('held','failed') and char_length(v_note)<3) then
    raise exception 'Customs event input is invalid' using errcode='22023';
  end if;
  select * into v_f from public.global_fulfillments where id=p_fulfillment_id for update;
  if not found then raise exception 'Supplier fulfillment was not found' using errcode='P0002'; end if;
  if v_f.status not in ('shipped','in_transit','delivered') and p_status='arrived' then
    raise exception 'Shipment must be in transit before recording arrival in Egypt' using errcode='23514';
  end if;
  if p_status in ('in_clearance','cleared','held','failed') and v_f.customs_status='not_arrived' then
    raise exception 'Shipment arrival in Egypt must be recorded first' using errcode='23514';
  end if;
  if v_f.customs_status='cleared' and p_status not in ('cleared','held') then
    raise exception 'Cleared customs records cannot return to clearance' using errcode='23514';
  end if;
  update public.global_fulfillments set customs_status=p_status,
    arrived_at_egypt=case when p_status='arrived' then coalesce(arrived_at_egypt,p_occurred_at) else arrived_at_egypt end,
    customs_reference=coalesce(v_ref,customs_reference),customs_note=v_note,customs_updated_at=now(),updated_at=now()
  where id=v_f.id;
  v_key:='customs:'||v_f.id::text||':'||to_char(p_occurred_at at time zone 'UTC','YYYYMMDDHH24MISSMS')||':'||p_status;
  insert into public.global_shipment_events(fulfillment_id,event_key,status,description,occurred_at,source)
    values(v_f.id,v_key,'customs_'||p_status,v_note,p_occurred_at,'manual') on conflict(fulfillment_id,event_key) do nothing;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(v_actor,'global_customs_status_recorded','global_fulfillment',v_f.id,
      jsonb_build_object('status',p_status,'reference_present',v_ref is not null,'note_present',v_note<>''));
  return true;
end;
$$;
revoke all on function public.record_global_customs_status(uuid,text,text,text,timestamptz) from public,anon;
grant execute on function public.record_global_customs_status(uuid,text,text,text,timestamptz) to authenticated;

notify pgrst,'reload schema';
commit;
