drop function if exists public.reply_support_ticket_with_attachment(uuid,text,text);
create or replace function public.reply_support_ticket_with_attachment(p_ticket_id uuid,p_body text,p_attachment_path text,p_internal boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype; v_message uuid;
begin
  if auth.uid() is null or not public.is_active_account() then raise exception 'Active account required' using errcode='42501'; end if;
  if coalesce(p_internal,false) and not public.has_staff_permission('support.manage') then raise exception 'Support permission required for internal notes' using errcode='42501'; end if;
  if length(btrim(coalesce(p_body,''))) not between 1 and 5000 then raise exception 'Message is required' using errcode='22023'; end if;
  select * into t from public.support_tickets where id=p_ticket_id and status not in ('resolved','closed')
    and (requester_id=auth.uid() or (vendor_id is not null and public.owns_vendor(vendor_id)) or public.has_staff_permission('support.manage')) for update;
  if not found then raise exception 'Open support ticket not found' using errcode='P0002'; end if;
  if p_attachment_path is not null and (p_attachment_path !~ ('^'||p_ticket_id::text||'/'||auth.uid()::text||'/[0-9a-f-]{36}\.(jpg|jpeg|png|webp|pdf|txt)$')
    or not exists(select 1 from storage.objects o where o.bucket_id='support-attachments' and o.name=p_attachment_path
      and o.metadata->>'mimetype' in ('image/jpeg','image/png','image/webp','application/pdf','text/plain')
      and (o.metadata->>'size')::bigint between 1 and 10485760)) then raise exception 'Attachment is invalid or inaccessible' using errcode='22023'; end if;
  insert into public.support_messages(ticket_id,author_id,body,is_internal,attachment_path)
    values(t.id,auth.uid(),btrim(p_body),coalesce(p_internal,false),p_attachment_path) returning id into v_message;
  update public.support_tickets set updated_at=now() where id=t.id;
  return v_message;
end;
$$;
revoke all on function public.reply_support_ticket_with_attachment(uuid,text,text,boolean) from public,anon;
grant execute on function public.reply_support_ticket_with_attachment(uuid,text,text,boolean) to authenticated;

create or replace function public.notify_support_activity()
returns trigger language plpgsql security definer set search_path='' as $$
declare t public.support_tickets%rowtype;
begin
  if new.is_internal then return new; end if;
  select * into t from public.support_tickets where id=new.ticket_id;
  if t.requester_role='vendor' then
    insert into public.notifications(user_id,title,body,data)
      select p.id,jsonb_build_object('ar','تذكرة دعم جديدة','en','New support ticket'),jsonb_build_object('ar',t.ticket_number||' · '||t.subject,'en',t.ticket_number||' · '||t.subject),jsonb_build_object('href','/admin/support','ticket_id',t.id)
      from public.profiles p where p.is_active and (p.role='super_admin'::public.user_role or (p.role='admin'::public.user_role and (not coalesce(p.staff_permissions_enforced,false) or exists(select 1 from public.staff_permission_grants g where g.profile_id=p.id and g.permission_key='support.manage'))));
  else
    insert into public.notifications(user_id,title,body,data) values(t.requester_id,jsonb_build_object('ar','رد جديد من الدعم','en','New support reply'),jsonb_build_object('ar','تم الرد على التذكرة '||t.ticket_number,'en','Support replied to '||t.ticket_number),jsonb_build_object('href','/account/support','ticket_id',t.id));
  end if;
  return new;
end;
$$;
revoke all on function public.notify_support_activity() from public,anon,authenticated;
