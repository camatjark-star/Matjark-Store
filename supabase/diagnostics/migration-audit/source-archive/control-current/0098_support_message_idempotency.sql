begin;

alter table public.support_tickets
  add column if not exists idempotency_fingerprint text;

alter table public.support_messages
  add column if not exists idempotency_key text,
  add column if not exists operation_fingerprint text;

create unique index if not exists support_messages_author_idempotency_unique
  on public.support_messages(author_id, idempotency_key)
  where idempotency_key is not null;

drop function if exists public.create_support_ticket(text, uuid, uuid, text, text, text);
-- Migration 0073 added an optional seventh argument. Dropping the old
-- signature is required before removing its default in the keyed RPC.
drop function if exists public.create_support_ticket(text, uuid, uuid, text, text, text, text);

create or replace function public.create_support_ticket(
  p_requester_role text,
  p_vendor_id uuid,
  p_order_id uuid,
  p_subject text,
  p_category text,
  p_body text,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_role public.user_role;
  v_key text := lower(coalesce(p_idempotency_key, ''));
  v_fingerprint text;
  v_existing_fingerprint text;
begin
  select p.role into v_role
  from public.profiles p
  where p.id = auth.uid() and p.is_active;
  if not found then raise exception 'Active account required' using errcode = '42501'; end if;
  if v_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'A valid support operation key is required' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_subject, ''))) not between 3 and 160
    or length(btrim(coalesce(p_body, ''))) not between 1 and 5000
  then raise exception 'Ticket subject and message are required' using errcode = '22023'; end if;
  if p_category is null or p_category not in ('orders', 'products', 'account', 'payments', 'settlements', 'shipping', 'other')
  then raise exception 'Invalid ticket category' using errcode = '22023'; end if;

  v_fingerprint := jsonb_build_array(p_requester_role, p_vendor_id, p_order_id,
    btrim(p_subject), p_category, btrim(p_body))::text;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':support-ticket:' || v_key, 0));

  select t.id, t.idempotency_fingerprint
    into v_id, v_existing_fingerprint
  from public.support_tickets t
  where t.requester_id = auth.uid() and t.idempotency_key = v_key;
  if found then
    if v_existing_fingerprint is not null and v_existing_fingerprint <> v_fingerprint then
      raise exception 'Support ticket key was reused with different content' using errcode = '22023';
    end if;
    return v_id;
  end if;

  if p_requester_role = 'vendor' then
    if v_role <> 'vendor'::public.user_role or p_vendor_id is null or not public.owns_vendor(p_vendor_id)
    then raise exception 'Merchant ownership required' using errcode = '42501'; end if;
    if p_order_id is not null and not exists (
      select 1 from public.orders o where o.id = p_order_id and o.vendor_id = p_vendor_id
    ) then raise exception 'Order is outside the merchant scope' using errcode = '42501'; end if;
  elsif p_requester_role = 'customer' then
    if v_role <> 'customer'::public.user_role or p_vendor_id is not null
    then raise exception 'Customer account required' using errcode = '42501'; end if;
    if p_order_id is not null and not exists (
      select 1 from public.orders o where o.id = p_order_id and o.customer_id = auth.uid()
    ) then raise exception 'Order is outside the customer scope' using errcode = '42501'; end if;
  else
    raise exception 'Invalid requester role' using errcode = '22023';
  end if;

  insert into public.support_tickets(
    requester_id, requester_role, vendor_id, order_id, subject, category, idempotency_key, idempotency_fingerprint
  ) values (
    auth.uid(), p_requester_role, p_vendor_id, p_order_id, btrim(p_subject), p_category, v_key, v_fingerprint
  ) returning id into v_id;

  insert into public.support_messages(ticket_id, author_id, body, idempotency_key, operation_fingerprint)
  values (v_id, auth.uid(), btrim(p_body), v_key, v_fingerprint);
  return v_id;
end;
$$;

drop function if exists public.reply_support_ticket(uuid, text);

create function public.reply_support_ticket(
  p_ticket_id uuid,
  p_body text,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.support_tickets%rowtype;
  v_role public.user_role;
  v_key text := lower(coalesce(p_idempotency_key, ''));
  v_message public.support_messages%rowtype;
  v_fingerprint text;
begin
  select p.role into v_role
  from public.profiles p
  where p.id = auth.uid() and p.is_active;
  if not found or v_role not in ('customer'::public.user_role, 'vendor'::public.user_role) then
    raise exception 'Active customer or merchant account required' using errcode = '42501';
  end if;
  if v_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'A valid support operation key is required' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_body, ''))) not between 1 and 5000 then
    raise exception 'Reply is required' using errcode = '22023';
  end if;

  select * into t
  from public.support_tickets
  where id = p_ticket_id
    and (requester_id = auth.uid() or (v_role = 'vendor'::public.user_role and vendor_id is not null and public.owns_vendor(vendor_id)))
  for update;
  if not found then raise exception 'Support ticket not found' using errcode = 'P0002'; end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':support-message:' || v_key, 0));
  v_fingerprint := jsonb_build_array(t.id, btrim(p_body), false, '')::text;
  select * into v_message
  from public.support_messages m
  where m.author_id = auth.uid() and m.idempotency_key = v_key;
  if found then
    if v_message.ticket_id <> t.id or v_message.operation_fingerprint is distinct from v_fingerprint then
      raise exception 'Support message key was reused with different content' using errcode = '22023';
    end if;
    return v_message.id;
  end if;
  if t.status in ('resolved', 'closed') then raise exception 'Open participant ticket not found' using errcode = 'P0002'; end if;

  insert into public.support_messages(ticket_id, author_id, body, idempotency_key, operation_fingerprint)
  values (t.id, auth.uid(), btrim(p_body), v_key, v_fingerprint)
  returning * into v_message;
  update public.support_tickets set updated_at = now() where id = t.id;
  return v_message.id;
end;
$$;

revoke all on function public.reply_support_ticket_with_attachment(uuid, text, text, boolean) from public, anon, authenticated;

create function public.reply_support_ticket_with_attachment(
  p_ticket_id uuid,
  p_body text,
  p_attachment_path text,
  p_internal boolean,
  p_idempotency_key text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.support_tickets%rowtype;
  v_key text := lower(coalesce(p_idempotency_key, ''));
  v_message public.support_messages%rowtype;
  v_fingerprint text;
begin
  if auth.uid() is null or not public.is_active_account() then
    raise exception 'Active account required' using errcode = '42501';
  end if;
  if coalesce(p_internal, false) and not public.has_staff_permission('support.manage') then
    raise exception 'Support permission required for internal notes' using errcode = '42501';
  end if;
  if v_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then raise exception 'A valid support operation key is required' using errcode = '22023'; end if;
  if length(btrim(coalesce(p_body, ''))) not between 1 and 5000 then
    raise exception 'Message is required' using errcode = '22023';
  end if;

  select * into t
  from public.support_tickets
  where id = p_ticket_id
    and (requester_id = auth.uid() or (vendor_id is not null and public.owns_vendor(vendor_id)) or public.has_staff_permission('support.manage'))
  for update;
  if not found then raise exception 'Support ticket not found' using errcode = 'P0002'; end if;

  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':support-message:' || v_key, 0));
  v_fingerprint := jsonb_build_array(t.id, btrim(p_body), coalesce(p_internal, false), coalesce(p_attachment_path, ''))::text;
  select * into v_message
  from public.support_messages m
  where m.author_id = auth.uid() and m.idempotency_key = v_key;
  if found then
    if v_message.ticket_id <> t.id or v_message.operation_fingerprint is distinct from v_fingerprint then
      raise exception 'Support message key was reused with different content' using errcode = '22023';
    end if;
    return v_message.id;
  end if;

  if t.status in ('resolved', 'closed') then raise exception 'Support ticket is closed' using errcode = 'P0002'; end if;
  if p_attachment_path is not null and (
    p_attachment_path !~ ('^' || p_ticket_id::text || '/' || auth.uid()::text || '/[0-9a-f-]{36}\.attachment$')
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'support-attachments'
        and o.name = p_attachment_path
        and o.metadata->>'mimetype' in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain')
        and (o.metadata->>'size')::bigint between 1 and 10485760
    )
  ) then raise exception 'Attachment is invalid or inaccessible' using errcode = '22023'; end if;

  insert into public.support_messages(ticket_id, author_id, body, is_internal, attachment_path, idempotency_key, operation_fingerprint)
  values (t.id, auth.uid(), btrim(p_body), coalesce(p_internal, false), p_attachment_path, v_key, v_fingerprint)
  returning * into v_message;
  update public.support_tickets set updated_at = now() where id = t.id;
  return v_message.id;
end;
$$;

revoke all on function public.admin_support_reply(uuid, text, boolean, text, text, uuid) from public, anon, authenticated;

create function public.admin_support_reply(
  p_ticket_id uuid,
  p_body text,
  p_internal boolean,
  p_status text,
  p_priority text,
  p_assigned_to uuid,
  p_attachment_path text,
  p_idempotency_key text
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  t public.support_tickets%rowtype;
  v_key text := lower(coalesce(p_idempotency_key, ''));
  v_message public.support_messages%rowtype;
  v_fingerprint text;
begin
  if not public.has_staff_permission('support.manage') then
    raise exception 'Support permission required' using errcode = '42501';
  end if;
  if v_key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or length(btrim(coalesce(p_body, ''))) not between 1 and 5000
    or p_status is null or p_status not in ('new', 'open', 'in_progress', 'waiting_customer', 'resolved', 'closed')
    or p_priority is null or p_priority not in ('low', 'normal', 'high', 'urgent')
  then raise exception 'Invalid support update' using errcode = '22023'; end if;
  if p_assigned_to is not null and not exists (
    select 1 from public.profiles p where p.id = p_assigned_to and p.role in ('admin', 'super_admin') and p.is_active
  ) then raise exception 'Assignee must be an active staff member' using errcode = '22023'; end if;

  select * into t from public.support_tickets where id = p_ticket_id for update;
  if not found then raise exception 'Ticket not found' using errcode = 'P0002'; end if;
  perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text || ':support-message:' || v_key, 0));
  v_fingerprint := jsonb_build_array(t.id, btrim(p_body), coalesce(p_internal, false),
    p_status, p_priority, p_assigned_to, coalesce(p_attachment_path, ''))::text;
  select * into v_message
  from public.support_messages m
  where m.author_id = auth.uid() and m.idempotency_key = v_key;
  if found then
    if v_message.ticket_id <> t.id or v_message.operation_fingerprint is distinct from v_fingerprint then
      raise exception 'Support message key was reused with different content' using errcode = '22023';
    end if;
    return true;
  end if;

  if p_attachment_path is not null and (
    p_attachment_path !~ ('^' || p_ticket_id::text || '/' || auth.uid()::text || '/[0-9a-f-]{36}\.attachment$')
    or not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'support-attachments'
        and o.name = p_attachment_path
        and o.metadata->>'mimetype' in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain')
        and (o.metadata->>'size')::bigint between 1 and 10485760
    )
  ) then raise exception 'Attachment is invalid or inaccessible' using errcode = '22023'; end if;

  insert into public.support_messages(ticket_id, author_id, body, is_internal, attachment_path, idempotency_key, operation_fingerprint)
  values (t.id, auth.uid(), btrim(p_body), coalesce(p_internal, false), p_attachment_path, v_key, v_fingerprint);
  update public.support_tickets
    set status = p_status, priority = p_priority, assigned_to = p_assigned_to, updated_at = now()
  where id = t.id;
  insert into public.audit_logs(actor_id, action, entity_type, entity_id, metadata)
  values (auth.uid(), 'support_ticket_updated', 'support_ticket', t.id,
    jsonb_build_object('status', p_status, 'priority', p_priority, 'internal', coalesce(p_internal, false), 'assigned_to', p_assigned_to));
  return true;
end;
$$;

revoke all on function public.create_support_ticket(text, uuid, uuid, text, text, text, text) from public, anon;
grant execute on function public.create_support_ticket(text, uuid, uuid, text, text, text, text) to authenticated;
revoke all on function public.reply_support_ticket(uuid, text, text) from public, anon;
grant execute on function public.reply_support_ticket(uuid, text, text) to authenticated;
revoke all on function public.reply_support_ticket_with_attachment(uuid, text, text, boolean, text) from public, anon;
grant execute on function public.reply_support_ticket_with_attachment(uuid, text, text, boolean, text) to authenticated;
revoke all on function public.admin_support_reply(uuid, text, boolean, text, text, uuid, text, text) from public, anon;
grant execute on function public.admin_support_reply(uuid, text, boolean, text, text, uuid, text, text) to authenticated;

commit;
