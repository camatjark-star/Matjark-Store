alter table public.support_tickets
  add column if not exists idempotency_key text;

create unique index if not exists support_tickets_requester_idempotency_unique
  on public.support_tickets(requester_id,idempotency_key)
  where idempotency_key is not null;

create or replace function public.create_support_ticket(
  p_requester_role text,
  p_vendor_id uuid,
  p_order_id uuid,
  p_subject text,
  p_category text,
  p_body text,
  p_idempotency_key text default null
)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_id uuid;
  v_role public.user_role;
begin
  select p.role into v_role
  from public.profiles p
  where p.id=auth.uid() and p.is_active;
  if not found then raise exception 'Active account required' using errcode='42501'; end if;
  if length(btrim(coalesce(p_subject,''))) not between 3 and 160
    or length(btrim(coalesce(p_body,''))) not between 1 and 5000
  then raise exception 'Ticket subject and message are required' using errcode='22023'; end if;
  if p_category not in ('orders','products','account','payments','settlements','shipping','other')
  then raise exception 'Invalid ticket category' using errcode='22023'; end if;

  if p_idempotency_key is not null then
    select id into v_id
    from public.support_tickets
    where requester_id=auth.uid() and idempotency_key=p_idempotency_key;
    if found then return v_id; end if;
  end if;

  if p_requester_role='vendor' then
    if v_role<>'vendor'::public.user_role or p_vendor_id is null or not public.owns_vendor(p_vendor_id)
    then raise exception 'Merchant ownership required' using errcode='42501'; end if;
    if p_order_id is not null and not exists(
      select 1 from public.orders o where o.id=p_order_id and o.vendor_id=p_vendor_id
    ) then raise exception 'Order is outside the merchant scope' using errcode='42501'; end if;
  elsif p_requester_role='customer' then
    if v_role<>'customer'::public.user_role or p_vendor_id is not null
    then raise exception 'Customer account required' using errcode='42501'; end if;
    if p_order_id is not null and not exists(
      select 1 from public.orders o where o.id=p_order_id and o.customer_id=auth.uid()
    ) then raise exception 'Order is outside the customer scope' using errcode='42501'; end if;
  else raise exception 'Invalid requester role' using errcode='22023'; end if;

  insert into public.support_tickets(
    requester_id,requester_role,vendor_id,order_id,subject,category,idempotency_key
  ) values(
    auth.uid(),p_requester_role,p_vendor_id,p_order_id,btrim(p_subject),p_category,p_idempotency_key
  ) returning id into v_id;

  insert into public.support_messages(ticket_id,author_id,body)
  values(v_id,auth.uid(),btrim(p_body));
  return v_id;
end $$;

revoke all on function public.create_support_ticket(text,uuid,uuid,text,text,text,text) from public,anon;
grant execute on function public.create_support_ticket(text,uuid,uuid,text,text,text,text) to authenticated;

create or replace function public.reply_support_ticket(p_ticket_id uuid,p_body text)
returns boolean language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; v_role public.user_role;
begin
  select p.role into v_role
  from public.profiles p
  where p.id=auth.uid() and p.is_active;
  if not found or v_role not in ('customer'::public.user_role,'vendor'::public.user_role) then
    raise exception 'Active customer or merchant account required' using errcode='42501';
  end if;
  if length(btrim(coalesce(p_body,''))) not between 1 and 5000 then
    raise exception 'Reply is required' using errcode='22023';
  end if;
  select * into t
  from public.support_tickets
  where id=p_ticket_id
    and status not in ('resolved','closed')
    and (requester_id=auth.uid()
      or (vendor_id is not null and public.owns_vendor(vendor_id)))
  for update;
  if not found then raise exception 'Open participant ticket not found' using errcode='P0002'; end if;

  if not exists(
    select 1
    from public.support_messages m
    where m.ticket_id=t.id
      and m.author_id=auth.uid()
      and m.body=btrim(p_body)
      and m.created_at>now()-interval '5 seconds'
  ) then
    insert into public.support_messages(ticket_id,author_id,body)
    values(t.id,auth.uid(),btrim(p_body));
  end if;

  update public.support_tickets set updated_at=now() where id=t.id;
  return true;
end $$;

revoke all on function public.reply_support_ticket(uuid,text) from public,anon;
grant execute on function public.reply_support_ticket(uuid,text) to authenticated;

create or replace function public.reply_support_ticket_with_attachment(
  p_ticket_id uuid,
  p_body text,
  p_attachment_path text,
  p_internal boolean default false
)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; v_message uuid;
begin
  if auth.uid() is null or not public.is_active_account()
  then raise exception 'Active account required' using errcode='42501'; end if;
  if coalesce(p_internal,false) and not public.has_staff_permission('support.manage')
  then raise exception 'Support permission required for internal notes' using errcode='42501'; end if;
  if length(btrim(coalesce(p_body,''))) not between 1 and 5000
  then raise exception 'Message is required' using errcode='22023'; end if;

  select * into t
  from public.support_tickets
  where id=p_ticket_id
    and status not in ('resolved','closed')
    and (requester_id=auth.uid()
      or (vendor_id is not null and public.owns_vendor(vendor_id))
      or public.has_staff_permission('support.manage'))
  for update;
  if not found then raise exception 'Open support ticket not found' using errcode='P0002'; end if;

  if p_attachment_path is not null and (
    p_attachment_path !~ ('^'||p_ticket_id::text||'/'||auth.uid()::text||'/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf|txt)$')
    or not exists(
      select 1
      from storage.objects o
      where o.bucket_id='support-attachments'
        and o.name=p_attachment_path
        and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp','application/pdf','text/plain')
        and (o.metadata->>'size')::bigint between 1 and 10485760
    )
  ) then raise exception 'Attachment is invalid or inaccessible' using errcode='22023'; end if;

  select id into v_message
  from public.support_messages m
  where m.ticket_id=t.id
    and m.author_id=auth.uid()
    and m.body=btrim(p_body)
    and m.is_internal=coalesce(p_internal,false)
    and m.created_at>now()-interval '5 seconds'
    and (m.attachment_path=p_attachment_path or (m.attachment_path is null and p_attachment_path is null))
  order by m.created_at desc
  limit 1;
  if v_message is not null then return v_message; end if;

  insert into public.support_messages(ticket_id,author_id,body,is_internal,attachment_path)
  values(t.id,auth.uid(),btrim(p_body),coalesce(p_internal,false),p_attachment_path)
  returning id into v_message;
  update public.support_tickets set updated_at=now() where id=t.id;
  return v_message;
end $$;

revoke all on function public.reply_support_ticket_with_attachment(uuid,text,text,boolean) from public,anon;
grant execute on function public.reply_support_ticket_with_attachment(uuid,text,text,boolean) to authenticated;
