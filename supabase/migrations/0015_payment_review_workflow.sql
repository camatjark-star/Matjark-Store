create or replace function public.review_payment(p_payment_id uuid, p_status public.payment_status, p_reason text default null)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare
  payment_row public.payments%rowtype;
  note text := left(btrim(coalesce(p_reason,'')),500);
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if p_status not in ('paid','failed') then raise exception 'Only approve or reject reviewable payments'; end if;
  if p_status='failed' and note='' then raise exception 'A rejection reason is required'; end if;
  select * into payment_row from public.payments where id=p_payment_id for update;
  if not found then raise exception 'Payment not found' using errcode='P0002'; end if;
  if payment_row.status <> 'pending' then raise exception 'Only pending payments can be reviewed'; end if;
  update public.payments set status=p_status,
    raw_response=coalesce(raw_response,'{}'::jsonb) || jsonb_build_object('reviewed_by',auth.uid(),'reviewed_at',now(),'review_note',nullif(note,''))
    where id=payment_row.id;
  update public.orders set payment_status=p_status where id=payment_row.order_id;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,metadata)
  values(auth.uid(),case when p_status='paid' then 'payment_approved' else 'payment_rejected' end,
    'payment',payment_row.id,jsonb_build_object('order_id',payment_row.order_id,'reason',nullif(note,''),'amount',payment_row.amount));
end;
$$;
revoke all on function public.review_payment(uuid,public.payment_status,text) from public,anon;
grant execute on function public.review_payment(uuid,public.payment_status,text) to authenticated;
