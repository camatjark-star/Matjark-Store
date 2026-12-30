-- Durable Web Push outbox, private ticket attachments, and private invoice archives.
create table if not exists public.web_push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (length(endpoint) between 1 and 2048),
  p256dh text not null check (length(p256dh) between 1 and 256),
  auth text not null check (length(auth) between 1 and 256),
  expiration_time timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_success_at timestamptz
);
create index if not exists web_push_subscriptions_user_idx on public.web_push_subscriptions(user_id);
alter table public.web_push_subscriptions enable row level security;
revoke all on public.web_push_subscriptions from anon,authenticated;
grant select,insert,update,delete on public.web_push_subscriptions to authenticated;
create policy web_push_subscription_owner_read on public.web_push_subscriptions for select to authenticated using(user_id=auth.uid() and public.is_active_account());
create policy web_push_subscription_owner_insert on public.web_push_subscriptions for insert to authenticated with check(user_id=auth.uid() and public.is_active_account());
create policy web_push_subscription_owner_update on public.web_push_subscriptions for update to authenticated using(user_id=auth.uid() and public.is_active_account()) with check(user_id=auth.uid() and public.is_active_account());
create policy web_push_subscription_owner_delete on public.web_push_subscriptions for delete to authenticated using(user_id=auth.uid() and public.is_active_account());

create table if not exists public.push_delivery_outbox (
  id bigint generated always as identity primary key,
  notification_id uuid not null unique references public.notifications(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','processing','delivered','dead')),
  attempts integer not null default 0 check(attempts>=0),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  delivered_at timestamptz,
  last_error text,
  created_at timestamptz not null default now()
);
create index if not exists push_delivery_due_idx on public.push_delivery_outbox(next_attempt_at,id) where status in ('pending','processing');
alter table public.push_delivery_outbox enable row level security;
revoke all on public.push_delivery_outbox from public,anon,authenticated;
grant select,insert,update,delete on public.push_delivery_outbox to service_role;

create or replace function public.enqueue_notification_push()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.push_delivery_outbox(notification_id,user_id)
  values(new.id,new.user_id)
  on conflict(notification_id) do nothing;
  return new;
end;
$$;
revoke all on function public.enqueue_notification_push() from public,anon,authenticated;
drop trigger if exists notifications_enqueue_push on public.notifications;
create trigger notifications_enqueue_push after insert on public.notifications for each row execute function public.enqueue_notification_push();
create or replace function public.claim_push_delivery_batch(p_limit integer default 50)
returns setof public.push_delivery_outbox language plpgsql security definer set search_path='' as $$
begin
  if auth.role() <> 'service_role' then raise exception 'Service role required' using errcode='42501'; end if;
  return query with due as (
    select id from public.push_delivery_outbox
    where ((status='pending' and next_attempt_at<=now()) or (status='processing' and locked_at<now()-interval '5 minutes'))
      and attempts<6 order by next_attempt_at,id for update skip locked limit greatest(1,least(coalesce(p_limit,50),200))
  ) update public.push_delivery_outbox q set status='processing',attempts=q.attempts+1,locked_at=now()
    from due where q.id=due.id returning q.*;
end;
$$;
revoke all on function public.claim_push_delivery_batch(integer) from public,anon,authenticated;
grant execute on function public.claim_push_delivery_batch(integer) to service_role;

-- A private bucket; storage names are ticket-id/user-id/random-id.ext.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('support-attachments','support-attachments',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf','text/plain'])
on conflict(id) do update set public=false,file_size_limit=10485760,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists support_attachments_participant_insert on storage.objects;
create policy support_attachments_participant_insert on storage.objects for insert to authenticated with check(
  bucket_id='support-attachments'
  and (storage.foldername(name))[1] ~* '^[0-9a-f-]{36}$'
  and (storage.foldername(name))[2]=auth.uid()::text
  and public.is_active_account()
  and exists(select 1 from public.support_tickets t where t.id::text=(storage.foldername(name))[1]
    and (t.requester_id=auth.uid() or (t.vendor_id is not null and public.owns_vendor(t.vendor_id)))
    and t.status not in ('resolved','closed'))
);
drop policy if exists support_attachments_linked_read on storage.objects;
create policy support_attachments_linked_read on storage.objects for select to authenticated using(
  bucket_id='support-attachments'
  and (public.has_staff_permission('support.manage') or exists(
    select 1 from public.support_messages m join public.support_tickets t on t.id=m.ticket_id
    where m.attachment_path=name and (t.requester_id=auth.uid() or (t.vendor_id is not null and public.owns_vendor(t.vendor_id)))
  ))
);

create or replace function public.reply_support_ticket_with_attachment(p_ticket_id uuid,p_body text,p_attachment_path text)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; v_message uuid;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  if length(btrim(coalesce(p_body,''))) not between 1 and 5000 then raise exception 'Message is required' using errcode='22023'; end if;
  select * into t from public.support_tickets where id=p_ticket_id and status not in ('resolved','closed')
    and (requester_id=auth.uid() or (vendor_id is not null and public.owns_vendor(vendor_id))) for update;
  if not found then raise exception 'Open support ticket not found' using errcode='P0002'; end if;
  if p_attachment_path is not null and (p_attachment_path !~ ('^'||p_ticket_id::text||'/'||auth.uid()::text||'/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf|txt)$')
    or not exists(select 1 from storage.objects o where o.bucket_id='support-attachments' and o.name=p_attachment_path
      and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp','application/pdf','text/plain')
      and (o.metadata->>'size')::bigint between 1 and 10485760)) then raise exception 'Attachment is invalid or inaccessible' using errcode='22023'; end if;
  insert into public.support_messages(ticket_id,author_id,body,attachment_path)
  values(t.id,auth.uid(),btrim(p_body),p_attachment_path) returning id into v_message;
  update public.support_tickets set updated_at=now() where id=t.id;
  return v_message;
end;
$$;
revoke all on function public.reply_support_ticket_with_attachment(uuid,text,text) from public,anon;
grant execute on function public.reply_support_ticket_with_attachment(uuid,text,text) to authenticated;

alter table public.invoices add column if not exists pdf_storage_path text;
alter table public.invoices add column if not exists pdf_sha256 text;
alter table public.invoices add column if not exists archived_at timestamptz;
create unique index if not exists invoices_pdf_storage_path_unique on public.invoices(pdf_storage_path) where pdf_storage_path is not null;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('invoice-archives','invoice-archives',false,20971520,array['application/pdf'])
on conflict(id) do update set public=false,file_size_limit=20971520,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists invoice_archives_related_read on storage.objects;
create policy invoice_archives_related_read on storage.objects for select to authenticated using(
  bucket_id='invoice-archives' and exists(
    select 1 from public.invoices i join public.orders o on o.id=i.order_id
    where i.pdf_storage_path=name and (
      (o.customer_id=auth.uid() and public.is_active_account())
      or (public.owns_vendor(o.vendor_id) and public.is_active_account())
      or public.has_staff_permission('orders.manage')
    )
  )
);
drop policy if exists invoices_related on public.invoices;
create policy invoices_related on public.invoices for select to authenticated using(
  exists(select 1 from public.orders o where o.id=order_id and (
    (o.customer_id=auth.uid() and public.is_active_account())
    or (public.owns_vendor(o.vendor_id) and public.is_active_account())
    or public.has_staff_permission('orders.manage')
  ))
);

