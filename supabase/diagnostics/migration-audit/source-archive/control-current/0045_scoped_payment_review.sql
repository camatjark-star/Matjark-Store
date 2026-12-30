-- Payment review is grantable separately; refunds and payment configuration remain owner-only.
alter table public.staff_permission_grants
  drop constraint if exists staff_permission_grants_permission_key_check;
alter table public.staff_permission_grants
  add constraint staff_permission_grants_permission_key_check
  check (permission_key in (
    'catalog.manage','orders.manage','customers.manage','inventory.manage',
    'marketing.manage','shipping.manage','reports.view','payments.manage'
  ));

create or replace function public.set_staff_permissions(
  p_profile_id uuid, p_full_access boolean, p_permission_keys text[] default array[]::text[]
)
returns boolean language plpgsql security definer set search_path = '' as $$
declare v_keys text[] := coalesce(p_permission_keys, array[]::text[]);
begin
  if public.current_app_role() <> 'super_admin'::public.user_role then raise exception 'Only the application owner can manage staff permissions' using errcode='42501'; end if;
  if p_profile_id is null or p_profile_id=auth.uid() then raise exception 'Invalid staff account' using errcode='22023'; end if;
  if exists (select 1 from unnest(v_keys) requested(permission_key) where requested.permission_key not in (
    'catalog.manage','orders.manage','customers.manage','inventory.manage','marketing.manage','shipping.manage','reports.view','payments.manage'
  )) then raise exception 'Unsupported staff permission' using errcode='22023'; end if;
  if p_full_access and cardinality(v_keys)>0 then raise exception 'Full access cannot include scoped permission values' using errcode='22023'; end if;
  if exists(select 1 from unnest(v_keys) requested(permission_key) group by requested.permission_key having count(*)>1) then raise exception 'Duplicate staff permissions are not allowed' using errcode='22023'; end if;
  perform 1 from public.profiles p where p.id=p_profile_id and p.role='admin'::public.user_role for update;
  if not found then raise exception 'Staff account not found' using errcode='P0002'; end if;
  delete from public.staff_permission_grants where profile_id=p_profile_id;
  update public.profiles set staff_permissions_enforced=not p_full_access,updated_at=now() where id=p_profile_id;
  if not p_full_access and cardinality(v_keys)>0 then
    insert into public.staff_permission_grants(profile_id,permission_key,granted_by)
    select p_profile_id,requested.permission_key,auth.uid() from unnest(v_keys) requested(permission_key);
  end if;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'staff_permissions_updated','profile',p_profile_id,jsonb_build_object('full_access',p_full_access,'permissions',case when p_full_access then array[]::text[] else v_keys end));
  return true;
end;
$$;

-- Payment reviewers may read payment rows, but refunds remain protected by their owner-only RPC.
drop policy if exists payments_related_read on public.payments;
create policy payments_related_read on public.payments for select to authenticated using (
  exists (
    select 1 from public.orders o where o.id=payments.order_id and (
      (o.customer_id=auth.uid() and public.is_active_account())
      or public.is_admin()
      or public.owns_vendor(o.vendor_id)
      or public.has_staff_permission('payments.manage')
    )
  )
);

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
      (old.status='delivered' and new.status='refunded' and actor_is_admin)
    ) then raise exception 'Invalid order status transition: % -> %',old.status,new.status using errcode='23514'; end if;
    if new.status='accepted' and new.accepted_at is null then new.accepted_at:=now(); end if;
    if new.status='delivered' and new.delivered_at is null then new.delivered_at:=now(); end if;
  end if;
  return new;
end;
$$;

create or replace function public.review_payment(p_payment_id uuid,p_status public.payment_status,p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
  payment_row public.payments%rowtype;
  note text:=left(btrim(coalesce(p_reason,'')),500);
begin
  if not public.has_staff_permission('payments.manage') then raise exception 'Payment review permission required' using errcode='42501'; end if;
  if p_status not in ('paid','failed') then raise exception 'Only approve or reject reviewable payments'; end if;
  if p_status='failed' and note='' then raise exception 'A rejection reason is required'; end if;
  select * into payment_row from public.payments where id=p_payment_id for update;
  if not found then raise exception 'Payment not found' using errcode='P0002'; end if;
  if payment_row.status<>'pending' then raise exception 'Only pending payments can be reviewed'; end if;
  update public.payments set status=p_status,
    raw_response=coalesce(raw_response,'{}'::jsonb)||jsonb_build_object('reviewed_by',auth.uid(),'reviewed_at',now(),'review_note',nullif(note,''))
    where id=payment_row.id;
  perform set_config('matjark.payment_review_rpc','on',true);
  update public.orders set payment_status=p_status where id=payment_row.order_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
    values(auth.uid(),case when p_status='paid' then 'payment_approved' else 'payment_rejected' end,
      'payment',payment_row.id,jsonb_build_object('order_id',payment_row.order_id,'reason',nullif(note,''),'amount',payment_row.amount));
end;
$$;
revoke all on function public.review_payment(uuid,public.payment_status,text) from public,anon;
grant execute on function public.review_payment(uuid,public.payment_status,text) to authenticated;

-- Keep the payments screen limited to payment and shipment summary fields.
create or replace function public.get_admin_payments_page(
  p_status text default 'all', p_page integer default 1, p_page_size integer default 25
)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  v_total bigint;
  v_page integer:=greatest(1,least(coalesce(p_page,1),10000));
  v_size integer:=greatest(1,least(coalesce(p_page_size,25),100));
  v_items jsonb;
begin
  if not public.has_staff_permission('payments.manage') then raise exception 'Payment review permission required' using errcode='42501'; end if;
  if p_status is null or p_status not in ('all','pending','paid','failed','refunded') then raise exception 'Invalid payment status' using errcode='22023'; end if;
  select count(*) into v_total from public.payments p where p_status='all' or p.status::text=p_status;
  select coalesce(jsonb_agg(to_jsonb(page_rows) order by page_rows.created_at desc),'[]'::jsonb) into v_items
  from (
    select p.id,p.order_id,o.order_number,o.status::text as order_status,p.method::text as method,
      p.status::text as status,p.amount,p.currency,p.provider_reference,
      jsonb_strip_nulls(jsonb_build_object('review_note',p.raw_response->'review_note','refund_reason',p.raw_response->'refund_reason','refund_reference',p.raw_response->'refund_reference')) as raw_response,p.created_at
    from public.payments p join public.orders o on o.id=p.order_id
    where p_status='all' or p.status::text=p_status
    order by p.created_at desc
    limit v_size offset (v_page-1)*v_size
  ) page_rows;
  return jsonb_build_object('total_count',v_total,'items',v_items);
end;
$$;
revoke all on function public.get_admin_payments_page(text,integer,integer) from public,anon;
grant execute on function public.get_admin_payments_page(text,integer,integer) to authenticated;
