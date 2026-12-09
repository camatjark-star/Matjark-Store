-- Private receipt storage for Vodafone Cash and InstaPay proof submissions.
alter table public.payments
  add column if not exists receipt_path text,
  add column if not exists receipt_submitted_at timestamptz;

create unique index if not exists payments_receipt_path_unique
  on public.payments(receipt_path) where receipt_path is not null;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('payment-receipts','payment-receipts',false,5242880,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set
  name=excluded.name,
  public=false,
  file_size_limit=excluded.file_size_limit,
  allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists payment_receipts_customer_insert on storage.objects;
create policy payment_receipts_customer_insert on storage.objects
for insert to authenticated
with check (
  bucket_id='payment-receipts'
  and (storage.foldername(name))[1] ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  and (storage.filename(name)) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.receipt$'
  and exists (
    select 1 from public.orders o
    join public.payments p on p.order_id=o.id
    where o.id::text=(storage.foldername(name))[1]
      and p.id::text||'.receipt'=storage.filename(name)
      and o.customer_id=auth.uid()
      and p.method in ('vodafone_cash','instapay')
      and p.status in ('pending','failed')
      and o.status not in ('cancelled','refunded')
      and public.is_active_account()
  )
);

drop policy if exists payment_receipts_customer_update on storage.objects;
create policy payment_receipts_customer_update on storage.objects
for update to authenticated
using (
  bucket_id='payment-receipts'
  and exists (
    select 1 from public.orders o
    join public.payments p on p.order_id=o.id
    where o.id::text=(storage.foldername(name))[1]
      and p.id::text||'.receipt'=storage.filename(name)
      and o.customer_id=auth.uid()
      and p.method in ('vodafone_cash','instapay')
      and p.status in ('pending','failed')
      and o.status not in ('cancelled','refunded')
      and public.is_active_account()
  )
)
with check (
  bucket_id='payment-receipts'
  and exists (
    select 1 from public.orders o
    join public.payments p on p.order_id=o.id
    where o.id::text=(storage.foldername(name))[1]
      and p.id::text||'.receipt'=storage.filename(name)
      and o.customer_id=auth.uid()
      and p.method in ('vodafone_cash','instapay')
      and p.status in ('pending','failed')
      and o.status not in ('cancelled','refunded')
      and public.is_active_account()
  )
);

drop policy if exists payment_receipts_related_read on storage.objects;
create policy payment_receipts_related_read on storage.objects
for select to authenticated
using (
  bucket_id='payment-receipts'
  and exists (
    select 1 from public.payments p
    join public.orders o on o.id=p.order_id
    where p.receipt_path=name
      and (
        (o.customer_id=auth.uid() and public.is_active_account())
        or public.has_staff_permission('payments.manage')
      )
  )
);

create or replace function public.submit_payment_receipt(p_order_id uuid,p_storage_path text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order public.orders%rowtype;
  v_payment public.payments%rowtype;
  v_expected_path text;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Active customer access required' using errcode='42501';
  end if;
  if p_order_id is null or p_storage_path is null then
    raise exception 'Order and receipt are required' using errcode='22023';
  end if;

  select * into v_order from public.orders where id=p_order_id and customer_id=auth.uid() for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  if v_order.status in ('cancelled','refunded') then raise exception 'Cancelled or refunded orders cannot accept a payment receipt'; end if;

  select * into v_payment from public.payments where order_id=v_order.id for update;
  if not found then raise exception 'Payment not found' using errcode='P0002'; end if;
  if v_payment.method not in ('vodafone_cash','instapay') then raise exception 'A transfer receipt is not supported for this payment method'; end if;
  if v_payment.status not in ('pending','failed') then raise exception 'Only pending or rejected payments can receive a receipt'; end if;

  v_expected_path:=v_order.id::text||'/'||v_payment.id::text||'.receipt';
  if p_storage_path<>v_expected_path then raise exception 'Receipt path does not match the order'; end if;
  if not exists (
    select 1 from storage.objects s
    where s.bucket_id='payment-receipts' and s.name=v_expected_path
      and s.owner_id=auth.uid()::text
      and s.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp')
      and (s.metadata->>'size')::bigint between 1 and 5242880
  ) then raise exception 'Receipt file is missing, invalid, or too large'; end if;

  update public.payments
  set receipt_path=v_expected_path,receipt_submitted_at=now(),status='pending',
      raw_response=coalesce(raw_response,'{}'::jsonb)-'review_note'
  where id=v_payment.id;

  perform set_config('matjark.payment_review_rpc','on',true);
  update public.orders set payment_status='pending' where id=v_order.id and payment_status is distinct from 'pending';

  insert into public.notifications(user_id,title,body,data)
  select p.id,
    jsonb_build_object('ar','إيصال تحويل جديد','en','New payment receipt'),
    jsonb_build_object('ar','أرسل العميل إيصال دفع للطلب رقم '||v_order.order_number,'en','A customer submitted a payment receipt for order '||v_order.order_number),
    jsonb_build_object('order_id',v_order.id,'payment_id',v_payment.id,'href','/admin/payments')
  from public.profiles p
  where p.is_active and (
    p.role='super_admin'::public.user_role
    or (p.role='admin'::public.user_role and (
      not coalesce(p.staff_permissions_enforced,false)
      or exists(select 1 from public.staff_permission_grants g where g.profile_id=p.id and g.permission_key='payments.manage')
    ))
  );

  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),'payment_receipt_submitted','payment',v_payment.id,
    jsonb_build_object('order_id',v_order.id,'method',v_payment.method::text,'replaced_previous',v_payment.receipt_path is not null));
end;
$$;
revoke all on function public.submit_payment_receipt(uuid,text) from public,anon;
grant execute on function public.submit_payment_receipt(uuid,text) to authenticated;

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
      p.status::text as status,p.amount,p.currency,p.provider_reference,p.receipt_path,p.receipt_submitted_at,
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

create or replace function public.review_payment(p_payment_id uuid,p_status public.payment_status,p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
  payment_row public.payments%rowtype;
  order_row public.orders%rowtype;
  note text:=left(btrim(coalesce(p_reason,'')),500);
begin
  if not public.has_staff_permission('payments.manage') then raise exception 'Payment review permission required' using errcode='42501'; end if;
  if p_status not in ('paid','failed') then raise exception 'Only approve or reject reviewable payments'; end if;
  if p_status='failed' and note='' then raise exception 'A rejection reason is required'; end if;
  select * into payment_row from public.payments where id=p_payment_id for update;
  if not found then raise exception 'Payment not found' using errcode='P0002'; end if;
  if payment_row.status<>'pending' then raise exception 'Only pending payments can be reviewed'; end if;
  if p_status='paid' and payment_row.method in ('vodafone_cash','instapay') and payment_row.receipt_path is null then
    raise exception 'A payment receipt is required before approving this transfer' using errcode='23514';
  end if;
  select * into order_row from public.orders where id=payment_row.order_id for update;
  if not found then raise exception 'Order not found' using errcode='P0002'; end if;
  if order_row.status in ('cancelled','refunded') then raise exception 'Cancelled or refunded orders cannot be approved as paid' using errcode='23514'; end if;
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
