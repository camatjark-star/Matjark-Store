-- Extend existing admin notification broadcasts without creating parallel tables.
create or replace function public.send_admin_notification(
  p_audience text,
  p_user_id uuid,
  p_title text,
  p_body text
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  inserted_count integer;
  recipient_role public.user_role;
  safe_title text := left(btrim(coalesce(p_title,'')),120);
  safe_body text := left(btrim(coalesce(p_body,'')),1000);
begin
  if not public.is_admin() then raise exception 'Administrator access required' using errcode='42501'; end if;
  if safe_title='' or safe_body='' then raise exception 'Title and message are required'; end if;
  if p_audience not in ('user','customers','merchants','staff','all') then raise exception 'Invalid audience'; end if;
  if p_audience='user' and p_user_id is null then raise exception 'A user is required'; end if;
  if p_audience='user' and not exists (select 1 from public.profiles p where p.id=p_user_id and p.is_active) then raise exception 'Active recipient not found'; end if;
  recipient_role := case when p_audience='customers' then 'customer'::public.user_role when p_audience='merchants' then 'vendor'::public.user_role else null end;

  insert into public.notifications(user_id,title,body,data)
  select p.id,jsonb_build_object('ar',safe_title,'en',safe_title),jsonb_build_object('ar',safe_body,'en',safe_body),
    jsonb_build_object('source','admin_broadcast','created_by',auth.uid(),'audience',p_audience)
  from public.profiles p
  where p.is_active and (
    (p_audience='user' and p.id=p_user_id)
    or (recipient_role is not null and p.role=recipient_role)
    or (p_audience='staff' and p.role in ('admin'::public.user_role,'super_admin'::public.user_role,'driver'::public.user_role))
    or (p_audience='all')
  );
  get diagnostics inserted_count = row_count;
  if inserted_count=0 then raise exception 'No active recipients found'; end if;
  insert into public.audit_logs(actor_id,action,entity_type,metadata)
  values(auth.uid(),'notifications_sent','notification',jsonb_build_object('audience',p_audience,'recipient_count',inserted_count));
  return inserted_count;
end;
$$;
revoke all on function public.send_admin_notification(text,uuid,text,text) from public,anon;
grant execute on function public.send_admin_notification(text,uuid,text,text) to authenticated;
