begin;

create table if not exists public.global_supplier_order_submissions (
  fulfillment_id uuid primary key references public.global_fulfillments(id) on delete cascade,
  provider_id text not null references public.global_dropship_providers(id),
  external_order_id text not null check (length(external_order_id) between 1 and 180),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(provider_id,external_order_id)
);
alter table public.global_supplier_order_submissions enable row level security;
revoke all on public.global_supplier_order_submissions from anon,authenticated;
grant select on public.global_supplier_order_submissions to authenticated;
drop policy if exists global_supplier_order_submissions_admin_read on public.global_supplier_order_submissions;
create policy global_supplier_order_submissions_admin_read
  on public.global_supplier_order_submissions for select to authenticated
  using (public.is_active_account()
    and (public.current_app_role()='super_admin'::public.user_role or public.has_staff_permission('orders.manage')));

create or replace function public.record_global_cj_order_submission(
  p_fulfillment_id uuid,
  p_provider_order_reference text
)
returns boolean language plpgsql security definer set search_path='' as $$
declare
  v_actor uuid:=auth.uid();
  v_f public.global_fulfillments%rowtype;
  v_reference text:=nullif(btrim(coalesce(p_provider_order_reference,'')),'');
  v_existing_reference text;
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
  select external_order_id into v_existing_reference from public.global_supplier_order_submissions
    where fulfillment_id=v_f.id;
  if found then
    if v_existing_reference=v_reference then return true; end if;
    raise exception 'A different CJ supplier order is already recorded' using errcode='23514';
  end if;

  insert into public.global_supplier_order_submissions(fulfillment_id,provider_id,external_order_id,created_by)
    values(v_f.id,'cj',v_reference,v_actor);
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
